import { describe, expect, it } from "vitest";
import { detectDate, detectIntent, extract, rulesAssistant } from "@/lib/assistant/rules";
import { EMPTY_STATE } from "@/lib/assistant/types";

const TODAY = "2026-12-03"; // יום חמישי
const run = (...messages: string[]) =>
  messages.reduce((prev, m) => rulesAssistant.reply(prev.state, m, TODAY), { state: EMPTY_STATE } as ReturnType<typeof rulesAssistant.reply>);

describe("זיהוי בעברית", () => {
  it.each([
    ["איבדתי ארנק שחור ליד הספרייה", "lost"],
    ["אני מחפשת את הארנק שאיבדתי", "lost"],
    ["מצאתי מפתחות", "found"],
    ["האם מישהו מצא ארנק?", "search"],
    ["שלום", undefined],
  ])("%s", (text, intent) => expect(detectIntent(text)).toBe(intent));

  it("מאפיינים עם אותיות שימוש", () => {
    expect(extract("איבדתי אתמול את האוזניות הלבנות שלי בקפיטריה", TODAY)).toEqual({
      category: "headphones", color: "white", location: "cafeteria", date: "2026-12-02",
    });
    expect(extract("תיק כחול עם מחשב", TODAY).category).toBe("bag");
    expect(extract("מחשב נייד במעבדות", TODAY)).toMatchObject({ category: "computer", location: "labs" });
  });

  it.each([
    ["היום", "2026-12-03"], ["שלשום", "2026-12-01"], ["לפני 5 ימים", "2026-11-28"],
    ["ב-1.12", "2026-12-01"], ["25/12", "2025-12-25"], ["1.11.26", "2026-11-01"], ["2026-11-03", "2026-11-03"],
    ["ביום ראשון", "2026-11-29"], ["31.2", undefined], ["1.1.2030", undefined], ["ככה", undefined],
  ])("תאריך: %s", (text, date) => expect(detectDate(text, TODAY)).toBe(date));
});

describe("שיחה", () => {
  it("ארנק שחור ליד הספרייה: שואל רק על תאריך", () => {
    const r = run("איבדתי ארנק שחור ליד הספרייה");
    expect(r).toMatchObject({ next: "ask", state: { intent: "lost", asking: "date" } });
    const end = run("איבדתי ארנק שחור ליד הספרייה", "אתמול");
    expect(end.next).toBe("draft");
    expect(end.state.draft).toEqual({
      category: "wallet", color: "black", location: "library", date: "2026-12-02",
      description: "איבדתי ארנק שחור ליד הספרייה",
    });
  });

  it("בחירה מרשימה ו'לא יודעת'", () => {
    const r = run("שלום", "מצאתי חפץ", "מפתחות", "לא יודעת", "קפיטריה", "היום");
    expect(r.next).toBe("draft");
    expect(r.state).toMatchObject({ intent: "found", draft: { category: "keys", color: "unknown", location: "cafeteria", date: TODAY } });
    expect(r.state.draft.description).toBeTruthy();
  });

  it("חיפוש", () => expect(run("האם מישהו מצא ארנק שחור")).toMatchObject({ next: "search", state: { draft: { category: "wallet", color: "black" } } }));
  it("קלט לא מובן מוביל לטופס", () => expect(run("בלה", "בלה", "בלה").next).toBe("form"));
});
