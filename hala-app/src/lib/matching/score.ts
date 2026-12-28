import { isNearby, type CategoryId, type ColorId, type LocationId } from "@/lib/constants";
import { normalizeHebrew } from "@/lib/text";

export const MATCH_THRESHOLD = 60;
const DATE_WINDOW_DAYS = 14;

export type Matchable = {
  category: CategoryId;
  color: ColorId;
  location: LocationId;
  date: string;
  description: string;
};

const STOPWORDS = new Set(
  "איבדתי אבד אבדו אבדה מצאתי נמצא נמצאו נמצאה ליד של את עם על אני היה הוא היא זה יש לי אתמול היום בערך כנראה צבע".split(" "),
);

function tokens(text: string) {
  return new Set(
    normalizeHebrew(text)
      .split(" ")
      .map((w) => (w.length > 3 ? w.replace(/^[ובהלמש]/, "") : w))
      .filter((w) => w.length > 1 && !STOPWORDS.has(w)),
  );
}

function descriptionScore(a: string, b: string) {
  const x = tokens(a);
  const y = tokens(b);
  if (!x.size || !y.size) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return 20 * (shared / Math.min(x.size, y.size));
}

function dayDiff(lost: string, found: string) {
  return Math.round((Date.parse(`${found}T00:00:00Z`) - Date.parse(`${lost}T00:00:00Z`)) / 86_400_000);
}

/** ציון 0–100. קטגוריה שונה, או מציאה יותר מיום לפני האובדן, פוסלות. */
export function matchScore(lost: Matchable, found: Matchable): number {
  if (lost.category !== found.category) return 0;
  const diff = dayDiff(lost.date, found.date);
  if (diff < -1) return 0;

  const colorUnknown = lost.color === "unknown" || found.color === "unknown";
  const color = colorUnknown ? 15 : lost.color === found.color ? 30 : 0;

  const placeUnknown = lost.location === "unknown" || found.location === "unknown";
  const place = placeUnknown
    ? 15
    : lost.location === found.location
      ? 30
      : isNearby(lost.location, found.location)
        ? 15
        : 0;

  const date = 20 * Math.max(0, 1 - Math.max(0, diff) / DATE_WINDOW_DAYS);
  return Math.round(color + place + date + descriptionScore(lost.description, found.description));
}
