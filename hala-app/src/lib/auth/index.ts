import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { newId, now, type Db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { hashPassword, needsRehash, passwordProblem, PASSWORD_MAX, verifyPassword } from "./password";

export { hashPassword } from "./password";

/** תוקף מוחלט של session, וניתוק אחרי חוסר פעילות. */
export const SESSION_DAYS = 7;
export const IDLE_HOURS = 48;
/** עדכון "שימוש אחרון" לכל היותר פעם בשעה, כדי לא לכתוב למסד בכל בקשה. */
const TOUCH_MS = 60 * 60_000;

/** הגבלת ניסיונות התחברות בחלון זמן נע. */
export const LOGIN_WINDOW_MINUTES = 15;
export const MAX_FAILURES_PER_EMAIL = 5;
export const MAX_FAILURES_PER_IP = 20;

export type Actor = { id: string; role: "student" | "admin"; display_name: string };

const registration = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email("כתובת דוא״ל לא תקינה")),
    password: z.string(),
    display_name: z.string().trim().min(2, "יש להזין שם תצוגה").max(40),
  })
  .superRefine((v, ctx) => {
    const problem = passwordProblem(v.password, v.email);
    if (problem) ctx.addIssue({ code: "custom", path: ["password"], message: problem });
  });

export async function register(
  db: Db,
  input: unknown,
  role: Actor["role"] = "student",
): Promise<Actor> {
  const parsed = registration.safeParse(input);
  if (!parsed.success) throw new AppError(parsed.error.issues[0].message);
  const { email, password, display_name } = parsed.data;
  const hash = await hashPassword(password);
  const id = newId();
  const result = await db
    .prepare(
      `INSERT INTO users (id,email,password_hash,display_name,role,created_at)
       VALUES (?,?,?,?,?,?) ON CONFLICT ((lower(email))) DO NOTHING`,
    )
    .run(id, email, hash, display_name, role, now());
  if (!result.changes) throw new AppError("כבר קיים חשבון עם כתובת הדוא״ל הזו");
  return { id, role, display_name };
}

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

function tooMany(oldest: string) {
  const left = Math.max(1, Math.ceil((Date.parse(oldest) + LOGIN_WINDOW_MINUTES * 60_000 - Date.now()) / 60_000));
  return new AppError(
    `יותר מדי ניסיונות התחברות שגויים. אפשר לנסות שוב בעוד ${left === 1 ? "דקה" : `${left} דקות`}.`,
  );
}

/**
 * כל ניסיון נרשם לפני בדיקת הסיסמה, ורק אז סופרים. כך גם ניסיונות מקבילים לא עוקפים את המגבלה.
 * ניסיון שנחסם נמחק, כדי שהחסימה תסתיים בזמן גם אם ממשיכים לנסות.
 * החסימה לפי דוא״ל חלה גם על כתובות שלא קיימות, כדי לא לחשוף אילו כתובות רשומות.
 */
async function claimAttempt(db: Db, email: string, ip: string | null) {
  const id = newId();
  await db.prepare("INSERT INTO login_attempts (id,email,ip,created_at) VALUES (?,?,?,?)").run(id, email, ip, now());
  const since = ago(LOGIN_WINDOW_MINUTES * 60_000);
  const count = (column: "email" | "ip", value: string) =>
    db
      .prepare(`SELECT count(*)::int n, min(created_at) oldest FROM login_attempts WHERE ${column} = ? AND created_at > ? AND id <> ?`)
      .get<{ n: number; oldest: string }>(value, since, id);
  const byEmail = await count("email", email);
  const byIp = ip ? await count("ip", ip) : undefined;
  const blocked = byEmail!.n >= MAX_FAILURES_PER_EMAIL ? byEmail : byIp && byIp.n >= MAX_FAILURES_PER_IP ? byIp : null;
  if (blocked) {
    await db.prepare("DELETE FROM login_attempts WHERE id = ?").run(id);
    throw tooMany(blocked.oldest);
  }
}

/**
 * התחברות עם הגבלת ניסיונות. ip מועבר רק כשיש proxy אמין לפני האפליקציה (FINDIT_TRUST_PROXY=1).
 */
export async function login(db: Db, email: string, password: string, ip: string | null = null): Promise<Actor> {
  const key = email.trim().toLowerCase().slice(0, 320);
  await claimAttempt(db, key, ip);
  const user = await db
    .prepare("SELECT * FROM users WHERE lower(email) = lower(?)")
    .get<Actor & { password_hash: string }>(key);
  const ok = await verifyPassword(password.slice(0, PASSWORD_MAX), user?.password_hash);
  if (!user || !ok) throw new AppError("דוא״ל או סיסמה שגויים");
  // הצלחה: מאפסים את מונה הכישלונות של הכתובת
  await db.prepare("DELETE FROM login_attempts WHERE email = ?").run(key);
  // גיבוב ישן משודרג בשקט לפרמטרים הנוכחיים (הסיסמה עצמה לא משתנה)
  if (needsRehash(user.password_hash)) {
    await db
      .prepare("UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ?")
      .run(await hashPassword(password.slice(0, PASSWORD_MAX)), user.id, user.password_hash);
  }
  return { id: user.id, role: user.role, display_name: user.display_name };
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** sessions שפג תוקפם נמחקים, וכך גם רשומות ניסיונות התחברות בנות יותר מיום. */
async function cleanup(db: Db) {
  await db.prepare("DELETE FROM sessions WHERE expires_at <= ? OR last_used_at <= ?").run(now(), ago(IDLE_HOURS * 3_600_000));
  await db.prepare("DELETE FROM login_attempts WHERE created_at <= ?").run(ago(86_400_000));
}

export async function createSession(db: Db, userId: string) {
  await cleanup(db);
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  const at = now();
  await db
    .prepare("INSERT INTO sessions (token_hash,user_id,expires_at,created_at,last_used_at) VALUES (?,?,?,?,?)")
    .run(hashToken(token), userId, expires.toISOString(), at, at);
  return { token, expires };
}

export async function userForToken(db: Db, token: string | undefined): Promise<Actor | null> {
  if (!token || token.length > 100) return null;
  const tokenHash = hashToken(token);
  const row = await db
    .prepare(
      `SELECT u.id, u.role, u.display_name, s.last_used_at FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ? AND (s.last_used_at IS NULL OR s.last_used_at > ?)`,
    )
    .get<Actor & { last_used_at: string | null }>(tokenHash, now(), ago(IDLE_HOURS * 3_600_000));
  if (!row) return null;
  if (!row.last_used_at || Date.parse(row.last_used_at) < Date.now() - TOUCH_MS) {
    await db.prepare("UPDATE sessions SET last_used_at = ? WHERE token_hash = ?").run(now(), tokenHash);
  }
  return { id: row.id, role: row.role, display_name: row.display_name };
}

export async function deleteSession(db: Db, token: string) {
  await db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
}
