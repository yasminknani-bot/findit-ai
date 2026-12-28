import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";

/** לוחץ על כפתור של פעולת שרת ומחכה לתשובה, לפני reload או מעבר דף שהיו מבטלים אותה. */
async function act(page: Page, button: Locator) {
  await Promise.all([page.waitForResponse((r) => r.request().method() === "POST"), button.click()]);
}

let seq = 0;
async function user(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/register");
  await page.getByLabel("שם תצוגה").fill(name);
  await page.getByLabel(/דוא״ל/).fill(`${name}-${Date.now()}-${seq++}@e2e.example`);
  await page.getByLabel(/סיסמה/).fill("Campus-pass-42");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "יצירת חשבון" }).click();
  await expect(page.getByRole("heading", { name: /שלום/ })).toBeVisible();
  return page;
}

async function adminPage(browser: Browser) {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/login");
  await page.getByLabel("דוא״ל").fill("admin@e2e.example");
  await page.getByLabel("סיסמה").fill("E2e-admin-2026");
  await page.getByRole("button", { name: "התחברות" }).click();
  await expect(page.getByRole("heading", { name: /שלום/ })).toBeVisible();
  return page;
}

type Item = { category: string; color: string; location: string; description: string; photo?: boolean };
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64",
);

async function report(page: Page, type: "lost" | "found", item: Item) {
  await page.goto(`/reports/new?type=${type}`);
  await page.getByLabel("סוג החפץ").selectOption({ label: item.category });
  await page.getByLabel("צבע").selectOption({ label: item.color });
  await page.getByLabel(/איפה/).selectOption({ label: item.location });
  await page.getByLabel("תיאור").fill(item.description);
  if (item.photo) await page.getByLabel(/תמונה/).setInputFiles({ name: "item.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "פרסום הדיווח" }).click();
  await expect(page.getByText("הדיווח נשמר")).toBeVisible();
  return page.url().split("/reports/")[1].split("?")[0];
}

async function openFirstNotification(page: Page, text: RegExp) {
  await page.goto("/notifications");
  await page.getByRole("button", { name: text }).first().click();
}

const headphones: Item = { category: "אוזניות", color: "שחור", location: "ספרייה", description: "אוזניות שחורות" };

test("אוזניות בספרייה: התראה בשני סדרי הפרסום, וקטגוריה שונה ללא התאמה", async ({ browser }) => {
  const lost = await user(browser, "lost1");
  const finder = await user(browser, "finder1");
  await report(lost, "lost", headphones);
  await report(finder, "found", headphones);
  await lost.reload();
  await expect(lost.getByRole("link", { name: /התראות.*1/ })).toBeVisible();
  await openFirstNotification(lost, /נמצא פריט שעשוי להתאים/);
  await expect(lost.getByRole("heading", { name: "החפץ שלך?" })).toBeVisible();

  const keys: Item = { category: "מפתחות", color: "כסוף", location: "קפיטריה", description: "צרור מפתחות" };
  const finder2 = await user(browser, "finder2");
  const lost2 = await user(browser, "lost2");
  await report(finder2, "found", keys);
  await report(lost2, "lost", keys);
  await expect(lost2.getByText(/מידת התאמה/)).toBeVisible();

  const lost3 = await user(browser, "lost3");
  await report(lost3, "lost", { ...keys, category: "ארנק", description: "ארנק" });
  await expect(lost3.getByText("אין התאמות כרגע")).toBeVisible();
});

test("תהליך מלא: תביעה, הרשאות לתמונה, הודעות, מסירה ודירוג", async ({ browser }) => {
  const item: Item = { category: "מחשב / טאבלט", color: "כסוף", location: "מעבדות מחשבים", description: "מחשב נייד כסוף", photo: true };
  const finder = await user(browser, "finder3");
  const owner = await user(browser, "owner3");
  const stranger = await user(browser, "stranger3");
  const foundId = await report(finder, "found", item);
  const photo = await finder.locator("img[alt='תמונת החפץ']").getAttribute("src");
  expect(photo).toBeTruthy();
  expect((await stranger.request.get(photo!)).status()).toBe(404);

  await owner.goto(`/reports/${foundId}`);
  await owner.getByRole("link", { name: /זה שלי/ }).click();
  await expect(owner.getByLabel("סוג החפץ")).toHaveValue("computer");
  await owner.getByLabel(/איפה/).selectOption({ label: "מעבדות מחשבים" });
  await owner.getByLabel("תיאור").fill("המחשב שלי");
  await owner.getByRole("button", { name: "פרסום הדיווח" }).click();
  await expect(owner.getByRole("heading", { name: "החפץ שלך?" })).toBeVisible();
  await owner.getByLabel(/סימנים מזהים/).fill("מדבקה של חתול על המכסה");
  await owner.getByRole("button", { name: "שליחת תביעת בעלות" }).click();
  await expect(owner.getByText("סטטוס: ממתינה לבדיקה")).toBeVisible();
  const claimUrl = owner.url();
  expect((await owner.request.get(photo!)).status()).toBe(404);
  await expect(owner.getByRole("heading", { name: "הודעות" })).toHaveCount(0);
  expect((await stranger.goto(claimUrl))?.status()).toBe(404);

  await openFirstNotification(finder, /הוגשה תביעת בעלות/);
  await expect(finder.getByText("מדבקה של חתול על המכסה")).toBeVisible();
  finder.once("dialog", (d) => d.accept());
  await finder.getByRole("button", { name: /אישור/ }).click();
  await expect(finder.getByText("סטטוס: אושרה")).toBeVisible();

  await owner.reload();
  expect((await owner.request.get(photo!)).status()).toBe(200);
  await owner.getByLabel("הודעה חדשה").fill("ניפגש בכניסה לספרייה ב-12?");
  await act(owner, owner.getByRole("button", { name: "שליחה" }));
  await finder.reload();
  await expect(finder.getByText("ניפגש בכניסה לספרייה ב-12?")).toBeVisible();
  finder.once("dialog", (d) => d.accept());
  await act(finder, finder.getByRole("button", { name: "מסרתי את החפץ" }));
  await owner.reload();
  await owner.getByRole("button", { name: "קיבלתי את החפץ" }).click();
  await expect(owner.getByText("סטטוס: החפץ הוחזר")).toBeVisible();
  await owner.getByRole("button", { name: "5 מתוך 5" }).click();
  await expect(owner.getByText("הדירוג שלך: 5")).toBeVisible();

  await stranger.goto("/search?category=computer");
  await expect(stranger.getByRole("status")).toHaveText(/לא נמצאו/);
});

test("שני תובעים: פרטים נוספים, העברה לאחראי והכרעה", async ({ browser }) => {
  const bag: Item = { category: "תיק", color: "סגול", location: "אודיטוריום", description: "תיק גב סגול" };
  const finder = await user(browser, "finder4");
  const [a, b] = [await user(browser, "claimA"), await user(browser, "claimB")];
  const foundId = await report(finder, "found", bag);
  for (const [page, detail] of [[a, "רוכסן שבור"], [b, "מחזיק מפתחות"]] as const) {
    await report(page, "lost", bag);
    await page.goto(`/reports/${foundId}`);
    await page.getByLabel(/סימנים מזהים/).fill(detail);
    await act(page, page.getByRole("button", { name: "שליחת תביעת בעלות" }));
  }
  await expect(b.getByText("סטטוס: במחלוקת")).toBeVisible();
  await b.getByLabel("פרטים מזהים נוספים").fill("בכיס הקדמי מחברת");
  await act(b, b.getByRole("button", { name: "שליחת הפרטים" }));

  await openFirstNotification(finder, /כמה טוענים/);
  await expect(finder.getByText("ממתינים לפרטים נוספים")).toBeVisible();
  finder.once("dialog", (d) => d.accept());
  await act(finder, finder.getByRole("button", { name: /העברה לאחראי/ }));
  await finder.reload();
  await expect(finder.getByText("ההחזרה מושהית")).toBeVisible();
  await expect(finder.getByRole("button", { name: /אישור/ })).toHaveCount(0);

  const admin = await adminPage(browser);
  await admin.goto("/admin");
  await admin.getByRole("link", { name: /תביעה 2/ }).click();
  await expect(admin.getByText("בכיס הקדמי מחברת")).toBeVisible();
  admin.once("dialog", (d) => d.accept());
  await admin.getByRole("button", { name: /אישור/ }).click();
  await expect(admin.getByText("אין מחלוקות פתוחות")).toBeVisible();
  await b.reload();
  await expect(b.getByText("סטטוס: אושרה")).toBeVisible();
  await a.reload();
  await expect(a.getByText("סטטוס: נדחתה")).toBeVisible();
});

test("נגישות: הצהרה נפתחת במקלדת, דילוג לתוכן מעביר פוקוס, ואין הפרות axe", async ({ page }) => {
  await page.goto("/login");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "דילוג לתוכן" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();

  const link = page.getByRole("link", { name: "הצהרת נגישות" });
  for (let i = 0; i < 10 && !(await link.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
  }
  await expect(link).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/accessibility$/);
  await expect(page.getByRole("heading", { level: 1, name: "הצהרת נגישות" })).toBeVisible();

  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
});

test("העוזר: ארנק שחור ליד הספרייה", async ({ browser }) => {
  const finder = await user(browser, "finder5");
  await report(finder, "found", { category: "ארנק", color: "שחור", location: "ספרייה", description: "ארנק עור" });
  const page = await user(browser, "lost5");
  await page.goto("/assistant");
  await page.getByLabel("הודעה לעוזר").fill("איבדתי ארנק שחור ליד הספרייה");
  await page.getByRole("button", { name: "שליחה" }).click();
  await expect(page.getByText("מתי הוא אבד?")).toBeVisible();
  await page.getByRole("button", { name: "אתמול" }).click();
  await expect(page.getByRole("heading", { name: "טיוטה: חפץ שאבד" })).toBeVisible();
  await expect(page.getByRole("link", { name: /ארנק · שחור/ })).toBeVisible();
  await expect(page.getByLabel("סוג החפץ")).toHaveValue("wallet");
  await expect(page.getByLabel("צבע")).toHaveValue("black");
  await page.getByRole("button", { name: "פרסום הדיווח" }).click();
  await expect(page.getByText(/מידת התאמה/)).toBeVisible();
});

test("אבטחה: דפים מוגנים, הרשאת אחראי, עוגייה, יציאה וחסימת ניסיונות", async ({ browser }) => {
  // בלי התחברות: כל דף מוגן מעביר להתחברות, ודפים ציבוריים נפתחים
  const guest = await (await browser.newContext()).newPage();
  for (const path of ["/", "/my", "/search", "/admin", "/notifications"]) {
    await guest.goto(path);
    await expect(guest).toHaveURL(/\/login$/);
  }
  await guest.goto("/accessibility");
  await expect(guest.getByRole("heading", { level: 1, name: "הצהרת נגישות" })).toBeVisible();
  expect((await guest.request.get("/api/photos/x")).status()).toBe(401);

  // סיסמה חלשה נדחית בהרשמה, עם הודעה נגישה
  await guest.goto("/register");
  await guest.getByLabel("שם תצוגה").fill("חלשה");
  await guest.getByLabel(/דוא״ל/).fill(`weak-${Date.now()}@e2e.example`);
  await guest.getByLabel(/סיסמה/).fill("password123");
  await guest.getByRole("checkbox").check();
  await guest.getByRole("button", { name: "יצירת חשבון" }).click();
  await expect(guest.locator("main").getByRole("alert")).toContainText("נפוצה");

  // סטודנט: עוגייה HttpOnly, אין גישה לניהול, ויציאה מוחקת את ה-session
  const email = `secure-${Date.now()}@e2e.example`;
  await guest.getByLabel(/דוא״ל/).fill(email);
  await guest.getByLabel(/סיסמה/).fill("Campus-pass-42");
  await guest.getByRole("button", { name: "יצירת חשבון" }).click();
  await expect(guest.getByRole("heading", { name: /שלום/ })).toBeVisible();
  const cookie = (await guest.context().cookies()).find((c) => c.name.endsWith("findit_session"));
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" });
  expect(cookie!.expires).toBeGreaterThan(Date.now() / 1000);
  expect((await guest.goto("/admin"))?.status()).toBe(404);
  await expect(guest.getByRole("link", { name: "ניהול" })).toHaveCount(0);
  await guest.getByRole("button", { name: "יציאה" }).click();
  await expect(guest).toHaveURL(/\/login$/);
  await guest.goto("/my");
  await expect(guest).toHaveURL(/\/login$/);
  // עוגייה ישנה שהועתקה לא מחזירה את ה-session
  await guest.context().addCookies([{ ...cookie!, sameSite: "Lax" }]);
  await guest.goto("/my");
  await expect(guest).toHaveURL(/\/login$/);

  // 5 ניסיונות שגויים חוסמים את הכתובת, גם כשמזינים אחר כך את הסיסמה הנכונה
  const tryLogin = async (password: string) => {
    await guest.getByLabel("דוא״ל").fill(email);
    await guest.getByLabel("סיסמה").fill(password);
    await Promise.all([
      guest.waitForResponse((r) => r.request().method() === "POST"),
      guest.getByRole("button", { name: "התחברות" }).click(),
    ]);
  };
  for (let i = 0; i < 5; i++) {
    await tryLogin(`wrong-pass-${i}`);
    await expect(guest.locator("main").getByRole("alert")).toContainText("שגויים");
  }
  await tryLogin("Campus-pass-42");
  await expect(guest.locator("main").getByRole("alert")).toContainText("יותר מדי ניסיונות");
  await expect(guest).toHaveURL(/\/login$/);
});
