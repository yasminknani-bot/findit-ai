import { CATEGORIES, COLORS, LOCATIONS } from "@/lib/constants";
import { localToday, normalizeHebrew } from "@/lib/text";
import { CATEGORY_WORDS, COLOR_WORDS, LOCATION_WORDS } from "./lexicon";
import type { Assistant, AssistantReply, AssistantState, Draft, Field, Intent } from "./types";

type Hit = { id: string; at: number; length: number };

/** המילה המוקדמת ביותר בטקסט; בשוויון – הביטוי הארוך. תומך באותיות שימוש צמודות. */
function firstMatch<K extends string>(text: string, words: Partial<Record<K, string[]>>): K | undefined {
  let best: Hit | undefined;
  for (const [id, list] of Object.entries(words) as [K, string[]][]) {
    for (const word of list) {
      const m = new RegExp(`(?:^| )[ובהלמשכ]{0,3}(${word})(?= |$)`).exec(text);
      if (!m) continue;
      const at = m.index + m[0].length - m[1].length;
      if (!best || at < best.at || (at === best.at && word.length > best.length)) {
        best = { id, at, length: word.length };
      }
    }
  }
  return best?.id as K | undefined;
}

export function detectIntent(raw: string): Intent | undefined {
  const t = normalizeHebrew(raw);
  if (/(^| )(מישהו מצא|מישהי מצאה|חפש|חפשי|תחפש|תחפשי|לחפש|חיפוש)( |$)/.test(t)) return "search";
  if (/(^| )ש?(איבדתי|אבדתי|אבד|אבדה|אבדו|נאבד|נאבדה|נאבדו|שכחתי|נעלם|נעלמה|נעלמו)( |$)/.test(t)) return "lost";
  if (/(^| )ש?(מצאתי|נמצא|נמצאה|נמצאו)( |$)/.test(t)) return "found";
  if (/(^| )(מחפש|מחפשת)( |$)/.test(t)) return "search";
}

const WEEKDAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];

export function detectDate(raw: string, today: string): string | undefined {
  const t = normalizeHebrew(raw);
  const [y, m, d] = today.split("-").map(Number);
  const ago = (days: number) => localToday(new Date(y, m - 1, d - days));
  const has = (w: string) => new RegExp(`(^| )${w}( |$)`).test(t);

  if (has("היום") || has("הבוקר") || has("עכשיו")) return today;
  if (has("אתמול")) return ago(1);
  if (has("שלשום") || has("לפני יומיים")) return ago(2);
  const days = /לפני (\d{1,2}) ימים/.exec(t);
  if (days) return ago(Number(days[1]));
  if (has("לפני שבוע")) return ago(7);

  const iso = /(?:^| )(\d{4}) (\d{2}) (\d{2})(?= |$)/.exec(t);
  const dm = /(?:^| )ב?(\d{1,2})[./](\d{1,2})(?:[./](\d{4}|\d{2}))?(?= |$)/.exec(t);
  if (iso || dm) {
    let [year, month, day] = iso
      ? [Number(iso[1]), Number(iso[2]), Number(iso[3])]
      : [dm![3] ? Number(dm![3]) : y, Number(dm![2]), Number(dm![1])];
    if (year < 100) year += 2000;
    let date = new Date(year, month - 1, day);
    if (date.getMonth() !== month - 1 || date.getDate() !== day) return undefined;
    if (localToday(date) > today && !iso && !dm![3]) date = new Date(year - 1, month - 1, day);
    return localToday(date) <= today ? localToday(date) : undefined;
  }

  const weekday = /(?:^| )ב?יום (ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)(?= |$)/.exec(t);
  if (weekday) {
    const back = (new Date(y, m - 1, d).getDay() - WEEKDAYS.indexOf(weekday[1]) + 7) % 7;
    return ago(back);
  }
}

export function extract(raw: string, today: string): Draft {
  const t = normalizeHebrew(raw);
  return {
    category: firstMatch(t, CATEGORY_WORDS),
    color: firstMatch(t, COLOR_WORDS),
    location: firstMatch(t, LOCATION_WORDS),
    date: detectDate(raw, today),
  };
}

const QUESTIONS: Record<Field, (intent?: Intent) => string> = {
  intent: () => "במה אפשר לעזור?",
  category: () => "איזה סוג חפץ זה?",
  color: () => "מה הצבע של החפץ?",
  location: (i) => (i === "found" ? "איפה מצאת אותו?" : "איפה בערך הוא אבד?"),
  date: (i) => (i === "found" ? "מתי מצאת אותו?" : "מתי הוא אבד? אפשר לכתוב גם תאריך, למשל 3.11"),
};

const list = (r: Record<string, string>) => Object.entries(r).map(([value, label]) => ({ value, label }));
const OPTIONS: Record<Field, { value: string; label: string }[]> = {
  intent: [
    { value: "lost", label: "איבדתי חפץ" },
    { value: "found", label: "מצאתי חפץ" },
    { value: "search", label: "אני רוצה לחפש" },
  ],
  category: list(CATEGORIES),
  color: list(COLORS),
  location: list(LOCATIONS),
  date: ["היום", "אתמול", "שלשום", "לפני שבוע"].map((label) => ({ value: label, label })),
};

const ORDER = ["category", "color", "location", "date"] as const;
const DONT_KNOW = /לא (יודע|יודעת|זוכר|זוכרת|בטוח|בטוחה|ידוע)/;
const MAX_MISSES = 2;

function reply(state: AssistantState, message: string, today: string): AssistantReply {
  const draft: Draft = { ...state.draft };
  const found = extract(message, today);
  const option = OPTIONS[state.asking ?? "intent"].find(
    (o) => o.label === message.trim() || o.value === message.trim(),
  );

  let intent = state.intent;
  if (!intent) {
    intent = (option?.value as Intent | undefined) ?? detectIntent(message);
  } else if (state.asking && state.asking !== "date" && state.asking !== "intent") {
    // תשובה לשאלה: בחירה מהרשימה, או "לא יודע" לצבע ולמיקום
    const field = state.asking;
    if (option) Object.assign(found, { [field]: option.value });
    else if (DONT_KNOW.test(message) && field !== "category") Object.assign(found, { [field]: "unknown" });
  }

  let progressed = !state.intent && !!intent;
  for (const key of ORDER) {
    if (found[key] && !draft[key]) {
      Object.assign(draft, { [key]: found[key] });
      progressed = true;
    }
  }
  // המשפט הראשון שמתאר חפץ משמש כתיאור; תשובות קצרות לשאלות אינן נוספות אליו.
  if (!draft.description && found.category && !option) draft.description = message.trim().slice(0, 500);

  const misses = progressed ? 0 : state.misses + 1;
  const base = { intent, draft, misses };
  const done = (next: "draft" | "search" | "form", text: string): AssistantReply => ({
    state: { ...base, asking: undefined }, text, options: [], next,
  });
  const ask = (field: Field, prefix = ""): AssistantReply => ({
    state: { ...base, asking: field },
    text: prefix + QUESTIONS[field](intent),
    options: OPTIONS[field],
    next: "ask",
  });

  if (misses > MAX_MISSES) {
    return done("form", "לא הצלחתי להבין. אפשר להמשיך בטופס הרגיל, עם הפרטים שכבר אספנו.");
  }
  const sorry = progressed || (!state.asking && !state.intent && misses === 1) ? "" : "לא הבנתי את התשובה. ";
  if (!intent) return ask("intent", sorry);
  if (intent === "search") {
    return draft.category || draft.color || draft.location
      ? done("search", "אלה הדיווחים שמצאתי:")
      : ask("category", sorry);
  }
  const missing = ORDER.find((key) => !draft[key]);
  if (missing) return ask(missing, sorry);

  draft.description ??= `${CATEGORIES[draft.category!]}${draft.color === "unknown" ? "" : `, צבע ${COLORS[draft.color!]}`}`;
  return done("draft", "הכנתי טיוטה. כדאי לבדוק את הפרטים, לתקן אם צריך ולאשר. הדיווח יישמר רק אחרי אישור.");
}

export const rulesAssistant = { reply } satisfies Assistant;
