import { describe, expect, it } from "vitest";
import { MATCH_THRESHOLD, matchScore, type Matchable } from "@/lib/matching/score";
import { PAIRS } from "./pairs";

const base: Matchable = { category: "wallet", color: "black", location: "library", date: "2026-11-10", description: "ארנק עור" };
const score = (over: Partial<Matchable>) => matchScore(base, { ...base, ...over });

describe("ניקוד", () => {
  it("זהות מלאה = 100", () => expect(score({})).toBe(100));
  it("קטגוריה שונה = 0", () => expect(score({ category: "bag" })).toBe(0));
  it("גבול יום לפני האובדן", () => {
    expect(score({ date: "2026-11-09" })).toBe(100);
    expect(score({ date: "2026-11-08" })).toBe(0);
  });
  it("תאריך דועך עד 14 יום", () => {
    expect(score({ date: "2026-11-17" })).toBe(90);
    expect(score({ date: "2026-12-30" })).toBe(80);
  });
  it("לא ידוע = חצי, סמוך = חצי", () => {
    expect(score({ color: "unknown" })).toBe(85);
    expect(score({ location: "main" })).toBe(85);
    expect(score({ location: "gym" })).toBe(70);
  });
});

describe("כיול על זוגות מתויגים", () => {
  it("דיוק של 75% לפחות", () => {
    const flagged = PAIRS.filter((p) => matchScore(p.lost, p.found) >= MATCH_THRESHOLD);
    const hits = flagged.filter((p) => p.relevant).length;
    const precision = hits / flagged.length;
    const recall = hits / PAIRS.filter((p) => p.relevant).length;
    console.log(`pairs=${PAIRS.length} precision=${precision.toFixed(2)} recall=${recall.toFixed(2)}`);
    expect(PAIRS).toHaveLength(40);
    expect(precision).toBeGreaterThanOrEqual(0.75);
    expect(recall).toBeGreaterThanOrEqual(0.75);
  });
});
