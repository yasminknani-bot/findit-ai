import { randomBytes } from "node:crypto";
import { afterAll } from "vitest";
import { openDb, newId, now, type Db } from "@/lib/db";
import type { Actor } from "@/lib/auth";
import { createReport } from "@/lib/services/reports";
import { localToday } from "@/lib/text";

// כל בדיקה מקבלת schema זמני משלה ב-Neon, שנמחק בסוף הקובץ.
const opened: Db[] = [];
afterAll(async () => {
  for (const db of opened.splice(0)) {
    await db.drop();
    await db.close();
  }
});

export function freshDb(): Db {
  const db = openDb(`test_${randomBytes(6).toString("hex")}`);
  opened.push(db);
  return db;
}

export async function setup() {
  const db = freshDb();
  const user = async (name: string, role: Actor["role"] = "student"): Promise<Actor> => {
    const id = newId();
    await db.prepare("INSERT INTO users VALUES (?,?,?,?,?,?)").run(id, `${name}@example.test`, "x", name, role, now());
    return { id, role, display_name: name };
  };
  return {
    db,
    finder: await user("finder"), a: await user("a"), b: await user("b"),
    stranger: await user("stranger"), admin: await user("admin", "admin"),
  };
}

export const headphones = (type: "lost" | "found", over: object = {}) => ({
  type, category: "headphones", color: "black", location: "library",
  date: localToday(), description: "אוזניות שחורות", ...over,
});

export function report(db: Db, actor: Actor, type: "lost" | "found", over: object = {}) {
  return createReport(db, actor, headphones(type, over));
}
