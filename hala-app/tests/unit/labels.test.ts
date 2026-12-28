import { describe, expect, it } from "vitest";
import { LOCATION_WORDS } from "@/lib/assistant/lexicon";
import { CATEGORIES, COLORS, isNearby, label, LOCATIONS } from "@/lib/constants";

describe("תוויות", () => {
  it("קוד מוכר מקבל תווית בעברית", () => {
    expect(label(CATEGORIES, "bag")).toBe("תיק");
    expect(label(COLORS, "white")).toBe("לבן");
    expect(label(LOCATIONS, "bus_stop")).toBe("תחנת אוטובוס");
  });

  it("ערך לא מוכר או ריק לעולם לא מוצג כ-undefined", () => {
    expect(label(CATEGORIES, "Backpack")).toBe("Backpack");
    expect(label(LOCATIONS, "")).toBe("לא ידוע");
    expect(label(COLORS, null)).toBe("לא ידוע");
    expect(label(CATEGORIES, "toString")).toBe("toString");
  });

  it("תחנת האוטובוס סמוכה לשער, וכל מיקום במילון קיים ברשימה", () => {
    expect(isNearby("bus_stop", "gate")).toBe(true);
    for (const id of Object.keys(LOCATION_WORDS)) expect(Object.hasOwn(LOCATIONS, id)).toBe(true);
  });
});
