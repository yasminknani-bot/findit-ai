import { randomBytes, scryptSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { cookieSettings } from "@/lib/auth/cookie";
import { hashPassword, needsRehash, passwordProblem, PARAMS, verifyPassword } from "@/lib/auth/password";

describe("גיבוב סיסמאות", () => {
  it("scrypt עם פרמטרים שמורים, salt אקראי ובדיקה נכונה", async () => {
    const a = await hashPassword("Campus-key7");
    const b = await hashPassword("Campus-key7");
    expect(a).toMatch(new RegExp(`^scrypt\\$${PARAMS.N}\\$${PARAMS.r}\\$${PARAMS.p}\\$[0-9a-f]{32}\\$[0-9a-f]{128}$`));
    expect(a).not.toBe(b);
    expect(a).not.toContain("Campus-key7");
    expect(await verifyPassword("Campus-key7", a)).toBe(true);
    expect(await verifyPassword("campus-key7", a)).toBe(false);
    expect(needsRehash(a)).toBe(false);
  });

  it("גיבוב ישן (salt:key) עדיין עובד ומסומן לשדרוג", async () => {
    const salt = randomBytes(16);
    const legacy = `${salt.toString("hex")}:${scryptSync("demo1234", salt, 64).toString("hex")}`;
    expect(await verifyPassword("demo1234", legacy)).toBe(true);
    expect(await verifyPassword("demo12345", legacy)).toBe(false);
    expect(needsRehash(legacy)).toBe(true);
  });

  it("גיבוב חסר או פגום נכשל בלי לזרוק שגיאה", async () => {
    for (const bad of [undefined, "", "x", "zz:yy", "scrypt$1$1$1$00$00", `scrypt$${2 ** 30}$8$1$${"00".repeat(16)}$${"00".repeat(64)}`]) {
      expect(await verifyPassword("anything1", bad)).toBe(false);
    }
  });
});

describe("מדיניות סיסמה", () => {
  it.each([
    ["short1", "לפחות 8"],
    ["onlyletters", "אותיות וגם ספרות"],
    ["1234567890", "אותיות וגם ספרות"],
    ["Password123", "נפוצה"],
    ["admin1234", "נפוצה"],
    ["dana2024x", null],
    ["סיסמה-בעברית7", null],
  ])("%s", (password, problem) => {
    const result = passwordProblem(password);
    if (problem) expect(result).toContain(problem);
    else expect(result).toBeNull();
  });

  it("לא זהה לכתובת הדוא״ל", () => {
    expect(passwordProblem("noam2024", "Noam2024@example.test")).toContain("דוא״ל");
    expect(passwordProblem("x".repeat(201) + "1")).toContain("ארוכה");
  });
});

describe("עוגיית session", () => {
  it("בפרודקשן: Secure עם __Host-", () => {
    expect(cookieSettings("findit.example.ac.il", "production")).toEqual({ name: "__Host-findit_session", secure: true });
  });
  it("בפיתוח ובהדגמה מקומית: בלי Secure, כי אין HTTPS", () => {
    expect(cookieSettings("findit.example.ac.il", "development").secure).toBe(false);
    expect(cookieSettings("127.0.0.1:3000", "production")).toEqual({ name: "findit_session", secure: false });
    expect(cookieSettings("localhost:3100", "production").secure).toBe(false);
  });
});
