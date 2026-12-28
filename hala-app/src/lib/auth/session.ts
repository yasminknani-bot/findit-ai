import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/lib/db";
import { cookieSettings } from "./cookie";
import { createSession, deleteSession, userForToken, type Actor } from "./index";

async function settings() {
  return cookieSettings((await headers()).get("host"));
}

export const currentUser = cache(async (): Promise<Actor | null> => {
  const { name } = await settings();
  return userForToken(getDb(), (await cookies()).get(name)?.value);
});

/** כל דף ופעולה מוגנים קוראים לזה; בלי session תקף עוברים להתחברות. */
export async function requireUser(): Promise<Actor> {
  return (await currentUser()) ?? redirect("/login");
}

/** דפים ופעולות של אחראי. משתמש רגיל מקבל 404, כדי לא לחשוף שהדף קיים. */
export async function requireAdmin(): Promise<Actor> {
  const user = await requireUser();
  if (user.role !== "admin") notFound();
  return user;
}

/** פותח session חדש. session קודם באותו דפדפן נמחק, כדי למנוע session fixation. */
export async function startSession(userId: string) {
  const { name, secure } = await settings();
  const jar = await cookies();
  const old = jar.get(name)?.value;
  if (old) await deleteSession(getDb(), old);
  const { token, expires } = await createSession(getDb(), userId);
  jar.set(name, token, { httpOnly: true, secure, sameSite: "lax", path: "/", expires });
}

export async function endSession() {
  const { name } = await settings();
  const jar = await cookies();
  const token = jar.get(name)?.value;
  if (token) await deleteSession(getDb(), token);
  jar.delete(name);
}

/**
 * כתובת ה-IP של הלקוח, להגבלת ניסיונות. משתמשים ב-X-Forwarded-For רק כשהוגדר FINDIT_TRUST_PROXY=1,
 * כלומר יש proxy אמין שמוסיף את הכתובת; אחרת כל לקוח יכול לזייף את הכותרת.
 * לוקחים את הכתובת האחרונה ברשימה, שהיא זו שה-proxy שלנו הוסיף.
 */
export async function clientIp(): Promise<string | null> {
  if (process.env.FINDIT_TRUST_PROXY !== "1") return null;
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return (forwarded || h.get("x-real-ip")?.trim() || null)?.slice(0, 64) ?? null;
}
