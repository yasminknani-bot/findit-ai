import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

/**
 * גיבוב סיסמאות ב-scrypt לפי המלצת OWASP: N=2^15, r=8, p=3 (כ-32MB זיכרון לכל גיבוב).
 * הפרמטרים נשמרים בתוך הגיבוב, כך שאפשר להחמיר אותם בעתיד ולשדרג גיבובים ישנים בהתחברות.
 */
export const PARAMS = { N: 2 ** 15, r: 8, p: 3 } as const;
/** הפורמט הישן (salt:key) נוצר עם ברירות המחדל של Node. */
const LEGACY = { N: 2 ** 14, r: 8, p: 1 } as const;
const KEY_BYTES = 64;
const SALT_BYTES = 16;
const MAXMEM = 128 * 1024 * 1024;

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 200;

type Parsed = { N: number; r: number; p: number; salt: Buffer; key: Buffer };

function derive(password: string, salt: Buffer, { N, r, p }: { N: number; r: number; p: number }) {
  const options: ScryptOptions = { N, r, p, maxmem: MAXMEM };
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, KEY_BYTES, options, (e, key) => (e ? reject(e) : resolve(key))),
  );
}

const HEX = /^[0-9a-f]+$/;

function parse(stored: string): Parsed | null {
  let N: number, r: number, p: number, salt: string, key: string;
  const parts = stored.split("$");
  if (parts.length === 6 && parts[0] === "scrypt") {
    [N, r, p] = parts.slice(1, 4).map(Number);
    [salt, key] = parts.slice(4);
  } else if (stored.split(":").length === 2) {
    ({ N, r, p } = LEGACY);
    [salt, key] = stored.split(":");
  } else {
    return null;
  }
  // גבולות לפרמטרים, כדי ששורה פגומה במסד לא תגרום לחישוב כבד מדי
  const sane = Number.isSafeInteger(N) && N >= 2 ** 10 && N <= 2 ** 20 && (N & (N - 1)) === 0
    && Number.isSafeInteger(r) && r >= 1 && r <= 32 && Number.isSafeInteger(p) && p >= 1 && p <= 16;
  if (!sane || !HEX.test(salt) || !HEX.test(key) || key.length !== KEY_BYTES * 2) return null;
  return { N, r, p, salt: Buffer.from(salt, "hex"), key: Buffer.from(key, "hex") };
}

export async function hashPassword(password: string) {
  const salt = randomBytes(SALT_BYTES);
  const key = await derive(password, salt, PARAMS);
  return `scrypt$${PARAMS.N}$${PARAMS.r}$${PARAMS.p}$${salt.toString("hex")}$${key.toString("hex")}`;
}

let dummy: Promise<string> | undefined;

/**
 * בודק סיסמה בזמן קבוע. גם כשהמשתמש לא קיים או שהגיבוב פגום מחשבים גיבוב באותה עלות,
 * כדי שזמן התגובה לא יחשוף אילו כתובות רשומות.
 */
export async function verifyPassword(password: string, stored: string | undefined): Promise<boolean> {
  const parsed = stored ? parse(stored) : null;
  const target = parsed ?? parse(await (dummy ??= hashPassword(randomBytes(16).toString("hex"))))!;
  const key = await derive(password, target.salt, target);
  return timingSafeEqual(key, target.key) && parsed !== null;
}

/** האם הגיבוב נוצר בפרמטרים ישנים וצריך לגבב מחדש אחרי התחברות מוצלחת. */
export function needsRehash(stored: string) {
  const parsed = parse(stored);
  return !parsed || !stored.startsWith("scrypt$") || parsed.N !== PARAMS.N || parsed.r !== PARAMS.r || parsed.p !== PARAMS.p;
}

/** סיסמאות נפוצות שמופיעות ראשונות ברשימות ניחוש. */
const COMMON = new Set([
  "password", "password1", "password12", "password123", "password1234", "passw0rd", "p@ssw0rd",
  "12345678", "123456789", "1234567890", "87654321", "11111111", "00000000", "12341234",
  "qwerty12", "qwerty123", "qwertyuiop", "1q2w3e4r", "q1w2e3r4", "1qaz2wsx", "abc12345", "abcd1234",
  "iloveyou", "iloveyou1", "admin123", "admin1234", "welcome1", "letmein1", "sunshine1", "football1",
]);

/** מחזיר הודעת שגיאה בעברית אם הסיסמה חלשה, או null אם היא תקינה. */
export function passwordProblem(password: string, email = ""): string | null {
  if (password.length < PASSWORD_MIN) return `הסיסמה חייבת לכלול לפחות ${PASSWORD_MIN} תווים`;
  if (password.length > PASSWORD_MAX) return `הסיסמה ארוכה מ-${PASSWORD_MAX} תווים`;
  if (!/\p{L}/u.test(password) || !/\p{Nd}/u.test(password)) return "הסיסמה חייבת לכלול גם אותיות וגם ספרות";
  const lower = password.toLowerCase();
  if (COMMON.has(lower)) return "הסיסמה נפוצה מדי וקלה לניחוש. יש לבחור סיסמה אחרת";
  const mail = email.trim().toLowerCase();
  if (mail && (lower === mail || lower === mail.split("@")[0])) return "הסיסמה לא יכולה להיות זהה לכתובת הדוא״ל";
  return null;
}
