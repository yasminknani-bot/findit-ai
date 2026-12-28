// מאפס אך ורק את schema ההדגמה (demo) ב-Neon ואת data/demo-photos. נתוני app אינם מושפעים.
import fs from "node:fs";
import { register } from "@/lib/auth";
import { dataPaths, openDb } from "@/lib/db";
import * as claims from "@/lib/services/claims";
import { createReport, matchesFor, rateMatch } from "@/lib/services/reports";
import { localToday } from "@/lib/text";

async function main() {
  const paths = dataPaths("demo");
  const old = openDb(paths.profile);
  await old.drop();
  await old.close();
  const db = openDb(paths.profile);
  fs.rmSync(paths.photos, { recursive: true, force: true });

  const password = "demo1234";
  const user = (name: string, display_name: string, role: "student" | "admin" = "student") =>
    register(db, { email: `${name}@demo.example`, password, display_name }, role);
  const finder = await user("finder", "נועם (מוצא)");
  const claimant1 = await user("claimant1", "דנה (תובעת 1)");
  const claimant2 = await user("claimant2", "יובל (תובע 2)");
  const admin = await user("admin", "אחראי אבידות", "admin");

  const day = (ago: number) => localToday(new Date(Date.now() - ago * 86_400_000));
  const add = (who: typeof finder, type: string, category: string, color: string, location: string, ago: number, description: string) =>
    createReport(db, who, { type, category, color, location, description, date: day(ago) });

  // מחזור שהושלם, כדי שמסך המדדים לא יהיה ריק
  const bottle = await add(claimant1, "lost", "bottle", "green", "gym", 3, "בקבוק מתכת ירוק");
  const bottleFound = await add(finder, "found", "bottle", "green", "gym", 3, "בקבוק ירוק ממתכת");
  await rateMatch(db, claimant1, (await matchesFor(db, claimant1, bottle.id))[0].id, true);
  const done = await claims.createClaim(db, claimant1, bottleFound.id, bottle.id, "מדבקה של הר בתחתית");
  await claims.approveClaim(db, finder, done.id);
  await claims.sendMessage(db, claimant1, done.id, "אפשר להיפגש ליד הקפיטריה ב-12?");
  await claims.markHanded(db, finder, done.id);
  await claims.confirmReceived(db, claimant1, done.id);
  await claims.rateClaim(db, claimant1, done.id, 5);

  // שני מאבדים של חפץ דומה; בהדגמה המוצא מדווח על האוזניות
  await add(claimant1, "lost", "headphones", "black", "library", 1, "אוזניות שחורות");
  await add(claimant2, "lost", "headphones", "black", "library", 1, "אוזניות שחורות עם כבל");
  await add(claimant2, "lost", "keys", "silver", "cafeteria", 2, "צרור מפתחות");
  await add(finder, "found", "wallet", "black", "library", 1, "ארנק שחור");
  await add(finder, "found", "glasses", "brown", "auditorium", 4, "משקפי שמש");

  await db.close();
  console.log(`ההדגמה אופסה. סיסמה לכולם: ${password}`);
  console.log(["finder", "claimant1", "claimant2", "admin"].map((n) => `  ${n}@demo.example`).join("\n"));
  void admin;
}

main();
