import type { CategoryId, ColorId, LocationId, ReportType } from "@/lib/constants";

export type Intent = ReportType | "search";
export type Draft = {
  category?: CategoryId;
  color?: ColorId;
  location?: LocationId;
  date?: string;
  description?: string;
};
export type Field = "intent" | "category" | "color" | "location" | "date";
export type AssistantState = { intent?: Intent; draft: Draft; asking?: Field; misses: number };

export type AssistantReply = {
  state: AssistantState;
  text: string;
  options: { value: string; label: string }[];
  /** ask – ממתין לתשובה; draft – טיוטה מוכנה לאישור; search – לבצע חיפוש; form – מעבר לטופס רגיל */
  next: "ask" | "draft" | "search" | "form";
};

/** נקודת החיבור: מימוש אחר (למשל מודל שפה) יכול להחליף את מימוש הכללים. */
export interface Assistant {
  reply(state: AssistantState, message: string, today: string): AssistantReply | Promise<AssistantReply>;
}

export const EMPTY_STATE: AssistantState = { draft: {}, misses: 0 };
