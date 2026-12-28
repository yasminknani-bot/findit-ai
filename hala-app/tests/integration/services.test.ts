import { randomBytes, scryptSync } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  createSession, deleteSession, IDLE_HOURS, login, MAX_FAILURES_PER_EMAIL, MAX_FAILURES_PER_IP, register,
  SESSION_DAYS, userForToken,
} from "@/lib/auth";
import { NotFound } from "@/lib/errors";
import * as admin from "@/lib/services/admin";
import * as claims from "@/lib/services/claims";
import { listNotifications, openNotification } from "@/lib/services/notifications";
import { attachPhoto, preparePhoto, readPhoto, visiblePhotoId } from "@/lib/services/photos";
import * as reports from "@/lib/services/reports";
import { freshDb, report, setup } from "./helpers";

describe("חשבונות", () => {
  it("הרשמה, התחברות ו-session", async () => {
    const db = freshDb();
    const user = await register(db, { email: "X@example.test", password: "Campus-key7", display_name: "נועם", role: "admin" });
    expect(user.role).toBe("student");
    await expect(register(db, { email: "x@example.test", password: "Campus-key7", display_name: "נועם" })).rejects.toThrow("כבר קיים");
    await expect(login(db, "x@example.test", "wrong")).rejects.toThrow("שגויים");
    await expect(login(db, "none@example.test", "Campus-key7")).rejects.toThrow("שגויים");
    const { token } = await createSession(db, (await login(db, "X@Example.test", "Campus-key7")).id);
    expect((await userForToken(db, token))?.id).toBe(user.id);
    expect(await userForToken(db, "bad")).toBeNull();
    await db.prepare("UPDATE sessions SET expires_at='2000-01-01'").run();
    expect(await userForToken(db, token)).toBeNull();
    await deleteSession(db, token);
  });

  it("סיסמה חלשה נדחית, והסיסמה נשמרת רק כגיבוב", async () => {
    const db = freshDb();
    const base = { email: "weak@example.test", display_name: "דנה" };
    await expect(register(db, { ...base, password: "password123" })).rejects.toThrow("נפוצה");
    await expect(register(db, { ...base, password: "onlyletters" })).rejects.toThrow("ספרות");
    await register(db, { ...base, password: "Strong-pass-9" });
    const row = await db.prepare("SELECT password_hash FROM users WHERE email = ?").get<{ password_hash: string }>(base.email);
    expect(row!.password_hash).toMatch(/^scrypt\$/);
    expect(row!.password_hash).not.toContain("Strong-pass-9");
  });

  it("חסימה אחרי 5 ניסיונות שגויים לכתובת, גם עם הסיסמה הנכונה, ושחרור אחרי החלון", async () => {
    const db = freshDb();
    await register(db, { email: "lock@example.test", password: "Campus-key7", display_name: "יובל" });
    for (let i = 0; i < MAX_FAILURES_PER_EMAIL; i++) {
      await expect(login(db, "lock@example.test", "wrong-pass1")).rejects.toThrow("שגויים");
    }
    await expect(login(db, "LOCK@example.test", "Campus-key7")).rejects.toThrow("יותר מדי");
    // כתובת אחרת לא מושפעת, וכתובת שלא קיימת נחסמת באותו אופן (לא חושף אילו כתובות רשומות)
    await register(db, { email: "other@example.test", password: "Campus-key7", display_name: "דנה" });
    await expect(login(db, "other@example.test", "Campus-key7")).resolves.toBeTruthy();
    for (let i = 0; i < MAX_FAILURES_PER_EMAIL; i++) await login(db, "ghost@example.test", "x").catch(() => {});
    await expect(login(db, "ghost@example.test", "x")).rejects.toThrow("יותר מדי");
    // ניסיון חסום לא מאריך את החסימה; כשהחלון עובר אפשר להתחבר, והמונה מתאפס
    expect((await db.prepare("SELECT count(*)::int n FROM login_attempts WHERE email = 'lock@example.test'").get<{ n: number }>())!.n)
      .toBe(MAX_FAILURES_PER_EMAIL);
    await db.prepare("UPDATE login_attempts SET created_at = '2000-01-01T00:00:00.000Z'").run();
    await expect(login(db, "lock@example.test", "Campus-key7")).resolves.toBeTruthy();
    expect((await db.prepare("SELECT count(*)::int n FROM login_attempts WHERE email = 'lock@example.test'").get<{ n: number }>())!.n)
      .toBe(0);
  });

  it("חסימה לפי IP כשיש proxy אמין", async () => {
    const db = freshDb();
    await register(db, { email: "ip@example.test", password: "Campus-key7", display_name: "נועם" });
    for (let i = 0; i < MAX_FAILURES_PER_IP; i++) {
      await login(db, `guess${i}@example.test`, "wrong-pass1", "203.0.113.7").catch(() => {});
    }
    await expect(login(db, "ip@example.test", "Campus-key7", "203.0.113.7")).rejects.toThrow("יותר מדי");
    await expect(login(db, "ip@example.test", "Campus-key7", "198.51.100.1")).resolves.toBeTruthy();
  });

  it("גיבוב ישן משודרג בהתחברות, בלי לשנות את הסיסמה", async () => {
    const db = freshDb();
    const salt = randomBytes(16);
    const legacy = `${salt.toString("hex")}:${scryptSync("demo1234", salt, 64).toString("hex")}`;
    await db.prepare("INSERT INTO users VALUES (?,?,?,?,?,?)").run("old-user", "old@example.test", legacy, "ותיק", "student", "2026-01-01");
    await login(db, "old@example.test", "demo1234");
    const { password_hash } = (await db.prepare("SELECT password_hash FROM users WHERE id = 'old-user'").get<{ password_hash: string }>())!;
    expect(password_hash).toMatch(/^scrypt\$/);
    await expect(login(db, "old@example.test", "demo1234")).resolves.toMatchObject({ id: "old-user" });
  });

  it("session: ניתוק אחרי חוסר פעילות, עדכון שימוש אחרון ומחיקת sessions ישנים", async () => {
    const db = freshDb();
    const user = await register(db, { email: "idle@example.test", password: "Campus-key7", display_name: "דנה" });
    const { token, expires } = await createSession(db, user.id);
    expect(expires.getTime() - Date.now()).toBeLessThanOrEqual(SESSION_DAYS * 86_400_000);
    const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
    await db.prepare("UPDATE sessions SET last_used_at = ?").run(hoursAgo(2));
    expect((await userForToken(db, token))?.id).toBe(user.id);
    const { last_used_at } = (await db.prepare("SELECT last_used_at FROM sessions").get<{ last_used_at: string }>())!;
    expect(Date.parse(last_used_at)).toBeGreaterThan(Date.now() - 60_000);
    await db.prepare("UPDATE sessions SET last_used_at = ?").run(hoursAgo(IDLE_HOURS + 1));
    expect(await userForToken(db, token)).toBeNull();
    await createSession(db, user.id);
    expect((await db.prepare("SELECT count(*)::int n FROM sessions").get<{ n: number }>())!.n).toBe(1);
  });
});

describe("דיווחים והתאמות", () => {
  it.each([["lost", "found"], ["found", "lost"]] as const)("התראה אחת למאבד: %s ואז %s", async (first, second) => {
    const { db, finder, a } = await setup();
    const owner = { lost: a, found: finder };
    await report(db, owner[first], first);
    const r = await report(db, owner[second], second);
    expect(await listNotifications(db, a)).toHaveLength(1);
    expect(await listNotifications(db, finder)).toHaveLength(0);
    await reports.updateReport(db, owner[second], r.id, { ...r, description: "אוזניות שחורות גדולות" });
    expect(await listNotifications(db, a)).toHaveLength(1);
  });

  it("קטגוריה שונה אינה מתאימה; עריכה יוצרת התאמה", async () => {
    const { db, finder, a } = await setup();
    await report(db, a, "lost");
    const f = await report(db, finder, "found", { category: "keys" });
    expect(await listNotifications(db, a)).toHaveLength(0);
    await reports.updateReport(db, finder, f.id, { ...f, category: "headphones" });
    expect(await listNotifications(db, a)).toHaveLength(1);
  });

  it("רק הבעלים עורך, מבטל או רואה התאמות", async () => {
    const { db, a, stranger } = await setup();
    const r = await report(db, a, "lost");
    await expect(reports.updateReport(db, stranger, r.id, r)).rejects.toThrow(NotFound);
    await expect(reports.cancelReport(db, stranger, r.id)).rejects.toThrow(NotFound);
    await expect(reports.matchesFor(db, stranger, r.id)).rejects.toThrow(NotFound);
    await reports.cancelReport(db, a, r.id);
    await expect(reports.viewReport(db, stranger, r.id)).rejects.toThrow(NotFound);
    expect(await reports.searchReports(db, stranger, {})).toHaveLength(0);
    await expect(reports.updateReport(db, a, r.id, r)).rejects.toThrow();
  });

  it("קלט לא תקין נדחה", async () => {
    const { db, a } = await setup();
    await expect(report(db, a, "lost", { date: "2999-01-01" })).rejects.toThrow("בעתיד");
    await expect(report(db, a, "lost", { category: "spaceship" })).rejects.toThrow();
    await expect(report(db, a, "lost", { description: "" })).rejects.toThrow();
  });

  it("חיפוש לפי מאפיינים, והתו % אינו תו כללי", async () => {
    const { db, a, finder } = await setup();
    await report(db, finder, "found", { description: "אוזניות שחורות Sony" });
    expect(await reports.searchReports(db, a, { color: "black", q: "Sony" })).toHaveLength(1);
    expect(await reports.searchReports(db, a, { color: "black", q: "sony" })).toHaveLength(1);
    expect(await reports.searchReports(db, a, { color: "red" })).toHaveLength(0);
    expect(await reports.searchReports(db, a, { q: "%" })).toHaveLength(0);
  });

  it("משוב רלוונטיות והתראה – רק לבעלים", async () => {
    const { db, a, finder, stranger } = await setup();
    const lost = await report(db, a, "lost");
    await report(db, finder, "found");
    const [m] = await reports.matchesFor(db, a, lost.id);
    await expect(reports.rateMatch(db, stranger, m.id, true)).rejects.toThrow(NotFound);
    await reports.rateMatch(db, a, m.id, true);
    const [n] = await listNotifications(db, a);
    await expect(openNotification(db, stranger, n.id)).rejects.toThrow(NotFound);
  });
});

async function claimed() {
  const s = await setup();
  const lost = await report(s.db, s.a, "lost");
  const found = await report(s.db, s.finder, "found");
  const claim = await claims.createClaim(s.db, s.a, found.id, lost.id, "מדבקה של ירח בפנים");
  return { ...s, lost, found, claim, status: async (id: string) => (await reports.findReport(s.db, id)).status };
}

describe("תביעות והחזרה", () => {
  it("תהליך מלא", async () => {
    const { db, a, finder, stranger, lost, found, claim, status } = await claimed();
    expect(await status(found.id)).toBe("verifying");
    await expect(claims.sendMessage(db, a, claim.id, "היי")).rejects.toThrow("אחרי אישור");
    await expect(claims.approveClaim(db, a, claim.id)).rejects.toThrow();
    await claims.approveClaim(db, finder, claim.id);
    await expect(claims.approveClaim(db, finder, claim.id)).rejects.toThrow();
    await claims.sendMessage(db, a, claim.id, "ניפגש בכניסה לספרייה?");
    expect((await claims.viewClaim(db, finder, claim.id)).messages).toHaveLength(1);
    await expect(claims.sendMessage(db, stranger, claim.id, "x")).rejects.toThrow(NotFound);
    await expect(claims.confirmReceived(db, a, claim.id)).rejects.toThrow("להמתין");
    await claims.markHanded(db, finder, claim.id);
    await expect(claims.closeClaim(db, finder, claim.id)).rejects.toThrow();
    await claims.confirmReceived(db, a, claim.id);
    expect([await status(lost.id), await status(found.id)]).toEqual(["returned", "returned"]);
    await claims.rateClaim(db, a, claim.id, 5);
    await expect(claims.rateClaim(db, a, claim.id, 9)).rejects.toThrow();
    const lost2 = await report(db, stranger, "lost");
    await expect(claims.createClaim(db, stranger, found.id, lost2.id, "סימן כלשהו")).rejects.toThrow("אינו פתוח");
    expect(await reports.searchReports(db, stranger, { type: "found" })).toHaveLength(0);
  });

  it("זר ומנהל אינם רואים תביעה רגילה", async () => {
    const { db, stranger, admin: adm, claim, found } = await claimed();
    for (const who of [stranger, adm]) {
      await expect(claims.viewClaim(db, who, claim.id)).rejects.toThrow(NotFound);
      expect(await claims.claimsOnFound(db, who, found.id)).toHaveLength(0);
    }
  });

  it("דחייה וביטול מחזירים לסטטוס פתוח", async () => {
    const x = await claimed();
    await claims.closeClaim(x.db, x.finder, x.claim.id);
    expect([await x.status(x.lost.id), await x.status(x.found.id)]).toEqual(["open", "open"]);
    await expect(claims.createClaim(x.db, x.a, x.found.id, x.lost.id, "ניסיון נוסף")).rejects.toThrow("כבר הגשת");
    const y = await claimed();
    await claims.approveClaim(y.db, y.finder, y.claim.id);
    await claims.closeClaim(y.db, y.a, y.claim.id);
    expect([await y.status(y.lost.id), await y.status(y.found.id)]).toEqual(["open", "open"]);
  });

  it("אי אפשר לתבוע חפץ שלך, או עם דיווח של אחר", async () => {
    const { db, a, b, finder } = await setup();
    const lost = await report(db, a, "lost");
    const found = await report(db, finder, "found");
    const own = await report(db, finder, "lost");
    await expect(claims.createClaim(db, finder, found.id, own.id, "סימן כלשהו")).rejects.toThrow();
    await expect(claims.createClaim(db, b, found.id, lost.id, "סימן כלשהו")).rejects.toThrow(NotFound);
  });

  async function dispute() {
    const x = await claimed();
    const lostB = await report(x.db, x.b, "lost");
    const second = await claims.createClaim(x.db, x.b, x.found.id, lostB.id, "שריטה בצד ימין");
    return { ...x, lostB, second };
  }

  it("שני תובעים: אין אישור לפני פרטים מכולם, והשני נדחה", async () => {
    const { db, a, b, finder, claim, second, lostB, status } = await dispute();
    expect((await claims.viewClaim(db, a, claim.id)).claim.status).toBe("disputed");
    await expect(claims.viewClaim(db, a, second.id)).rejects.toThrow(NotFound);
    await expect(claims.approveClaim(db, finder, claim.id)).rejects.toThrow("להמתין");
    await claims.addExtraDetails(db, a, claim.id, "מספר סידורי מסתיים ב-42");
    await expect(claims.approveClaim(db, finder, claim.id)).rejects.toThrow("להמתין");
    await claims.addExtraDetails(db, b, second.id, "לא זוכרת עוד פרטים");
    await claims.approveClaim(db, finder, claim.id);
    expect((await claims.viewClaim(db, b, second.id)).claim.status).toBe("rejected");
    expect(await status(lostB.id)).toBe("open");
  });

  it("העברה לאחראי: השהיה, והכרעה שלו בלבד", async () => {
    const { db, a, finder, admin: adm, stranger, claim, found, status } = await dispute();
    await claims.escalate(db, finder, claim.id);
    expect(await status(found.id)).toBe("suspended");
    await expect(claims.approveClaim(db, finder, claim.id)).rejects.toThrow();
    await expect(admin.suspendedReports(db, stranger)).rejects.toThrow(NotFound);
    expect(await admin.suspendedReports(db, adm)).toHaveLength(1);
    await claims.approveClaim(db, adm, claim.id);
    await expect(claims.viewClaim(db, adm, claim.id)).rejects.toThrow(NotFound);
    await claims.sendMessage(db, a, claim.id, "תודה");
  });

  it("האחראי דוחה את כולן והדיווח נפתח מחדש", async () => {
    const { db, finder, admin: adm, claim, second, found, status } = await dispute();
    await claims.escalate(db, finder, claim.id);
    await claims.closeClaim(db, adm, claim.id);
    await claims.closeClaim(db, adm, second.id);
    expect(await status(found.id)).toBe("open");
  });

  it("המסד עצמו חוסם שני אישורים ומעבר סטטוס לא חוקי נדחה", async () => {
    const { db, claim, second, found } = await dispute();
    await db.prepare("UPDATE claims SET status='approved' WHERE id=?").run(claim.id);
    await expect(db.prepare("UPDATE claims SET status='approved' WHERE id=?").run(second.id)).rejects.toThrow(/unique/);
    await expect(reports.setStatus(db, found.id, "returned")).rejects.toThrow("אינה אפשרית");
  });

  it("כישלון באמצע פעולה אינו משאיר שינוי חלקי", async () => {
    const { db, b, finder } = await setup();
    const found = await report(db, finder, "found");
    const lost = await report(db, b, "lost");
    await db.exec(`CREATE FUNCTION ${db.schema}.boom() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'boom'; END $$`);
    await db.exec(`CREATE TRIGGER boom BEFORE INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION ${db.schema}.boom()`);
    await expect(claims.createClaim(db, b, found.id, lost.id, "סימן כלשהו")).rejects.toThrow("boom");
    expect((await reports.findReport(db, found.id)).status).toBe("open");
    expect(await claims.myClaims(db, b)).toHaveLength(0);
  });

  it("פעולות מקבילות על אותו חפץ אינן יוצרות שני אישורים", async () => {
    const { db, a, b, finder, claim, second } = await dispute();
    await claims.addExtraDetails(db, a, claim.id, "פרט נוסף ראשון");
    await claims.addExtraDetails(db, b, second.id, "פרט נוסף שני");
    const results = await Promise.allSettled([
      claims.approveClaim(db, finder, claim.id),
      claims.approveClaim(db, finder, second.id),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("מדדים", async () => {
    const { db, a, finder, admin: adm, claim } = await claimed();
    await claims.approveClaim(db, finder, claim.id);
    await claims.markHanded(db, finder, claim.id);
    await claims.confirmReceived(db, a, claim.id);
    await claims.rateClaim(db, a, claim.id, 4);
    expect(await admin.metrics(db, adm)).toMatchObject({
      lostTotal: 1, returnRate: 100, matchWithin24h: 100, matchWithin24hBoth: 100, unmatchedRate: 0,
      satisfaction: 4, ratings: 1, returnedWithin72h: 100, relevance: null,
    });
    await expect(admin.metrics(db, a)).rejects.toThrow(NotFound);
  });
});

describe("תמונות", () => {
  const image = () => sharp({ create: { width: 8, height: 8, channels: 3, background: "red" } }).jpeg();

  it("הרשאות צפייה לאורך התהליך", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "findit-"));
    const { db, a, b, finder, stranger, admin: adm } = await setup();
    const found = await report(db, finder, "found");
    const lost = await report(db, a, "lost");
    const data = await preparePhoto(await image().toBuffer());
    await attachPhoto(db, dir, finder, found.id, data);
    await attachPhoto(db, dir, a, lost.id, data);
    await expect(attachPhoto(db, dir, stranger, found.id, data)).rejects.toThrow(NotFound);
    const fp = (await visiblePhotoId(db, finder, found.id))!;
    const lp = (await visiblePhotoId(db, a, lost.id))!;
    const sees = async (who: typeof a, id: string) => {
      try { return (await readPhoto(db, dir, who, id)).data.length > 0; } catch (e) { expect(e).toBeInstanceOf(NotFound); return false; }
    };
    const seeAll = async (users: (typeof a)[], id: string) => Promise.all(users.map((u) => sees(u, id)));
    expect(await seeAll([a, b, stranger, adm], fp)).toEqual([false, false, false, false]);
    expect(await seeAll([finder, stranger, adm], lp)).toEqual([false, false, false]);

    const c = await claims.createClaim(db, a, found.id, lost.id, "סימן מזהה");
    expect(await sees(a, fp)).toBe(false);
    expect(await sees(finder, lp)).toBe(true);
    const lostB = await report(db, b, "lost");
    await claims.createClaim(db, b, found.id, lostB.id, "סימן אחר");
    await claims.escalate(db, finder, c.id);
    expect([await sees(adm, fp), await sees(a, fp)]).toEqual([true, false]);
    await claims.approveClaim(db, adm, c.id);
    expect(await seeAll([a, b, adm, stranger], fp)).toEqual([true, false, false, false]);
    await claims.closeClaim(db, finder, c.id);
    expect([await sees(a, fp), await sees(finder, lp)]).toEqual([false, false]);
    fs.rmSync(dir, { recursive: true });
  });

  it("קובץ מזויף נדחה ו-EXIF נמחק", async () => {
    await expect(preparePhoto(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' width='1' height='1'/>"))).rejects.toThrow("תקינה");
    await expect(preparePhoto(Buffer.alloc(6 * 1024 * 1024))).rejects.toThrow("5MB");
    const tagged = await image().withExif({ IFD0: { Copyright: "secret" } }).toBuffer();
    expect((await sharp(tagged).metadata()).exif).toBeTruthy();
    expect((await sharp(await preparePhoto(tagged)).metadata()).exif).toBeUndefined();
  });
});
