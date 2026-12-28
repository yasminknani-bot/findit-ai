"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { rulesAssistant } from "@/lib/assistant/rules";
import type { AssistantReply, AssistantState } from "@/lib/assistant/types";
import { login, register } from "@/lib/auth";
import { clientIp, endSession, requireUser, startSession } from "@/lib/auth/session";
import { CATEGORIES, COLORS, label, LOCATIONS } from "@/lib/constants";
import { dataPaths, getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import * as claims from "@/lib/services/claims";
import { markAllRead, openNotification } from "@/lib/services/notifications";
import { attachPhoto, MAX_PHOTO_BYTES, preparePhoto } from "@/lib/services/photos";
import * as reports from "@/lib/services/reports";
import { localToday } from "@/lib/text";

export type FormState = { error?: string; ok?: string };

const str = (f: FormData, key: string) => {
  const v = f.get(key);
  return typeof v === "string" ? v : "";
};

/** שגיאות צפויות חוזרות לטופס; redirect ושגיאות אחרות ממשיכות הלאה. */
async function guard(fn: () => Promise<FormState | void>): Promise<FormState> {
  try {
    return (await fn()) ?? {};
  } catch (e) {
    if (e instanceof AppError) return { error: e.message };
    throw e;
  }
}

export async function loginAction(_: FormState, f: FormData) {
  return guard(async () => {
    const user = await login(getDb(), str(f, "email"), str(f, "password"), await clientIp());
    await startSession(user.id);
    redirect("/");
  });
}

export async function registerAction(_: FormState, f: FormData) {
  return guard(async () => {
    const input = { email: str(f, "email"), password: str(f, "password"), display_name: str(f, "display_name") };
    if (f.get("consent") !== "on") throw new AppError("יש לאשר את תנאי השימוש במידע");
    const user = await register(getDb(), input);
    await startSession(user.id);
    redirect("/");
  });
}

export async function logoutAction() {
  await endSession();
  redirect("/login");
}

const reportFields = (f: FormData) => ({
  type: str(f, "type"), category: str(f, "category"), color: str(f, "color"),
  location: str(f, "location"), date: str(f, "date"), description: str(f, "description"),
});

async function photoFrom(f: FormData) {
  const file = f.get("photo");
  if (!(file instanceof File) || !file.size) return null;
  if (file.size > MAX_PHOTO_BYTES) throw new AppError("התמונה גדולה מ-5MB");
  return preparePhoto(Buffer.from(await file.arrayBuffer()));
}

export async function saveReportAction(_: FormState, f: FormData) {
  const user = await requireUser();
  return guard(async () => {
    const id = str(f, "id");
    const photo = await photoFrom(f); // לפני השמירה, כדי שתמונה פגומה לא תיצור דיווח כפול
    const report = id
      ? await reports.updateReport(getDb(), user, id, reportFields(f))
      : await reports.createReport(getDb(), user, reportFields(f));
    if (photo) await attachPhoto(getDb(), dataPaths().photos, user, report.id, photo);
    const claimFor = str(f, "claimFor");
    if (!id && report.type === "lost" && claimFor) redirect(`/reports/${encodeURIComponent(claimFor)}?lost=${report.id}`);
    redirect(`/reports/${report.id}?saved=1`);
  });
}

export async function cancelReportAction(_: FormState, f: FormData) {
  const user = await requireUser();
  return guard(async () => {
    await reports.cancelReport(getDb(), user, str(f, "id"));
    redirect("/my");
  });
}

export async function rateMatchAction(_: FormState, f: FormData) {
  const user = await requireUser();
  return guard(async () => {
    await reports.rateMatch(getDb(), user, str(f, "id"), str(f, "relevant") === "1");
    revalidatePath("/reports/[id]", "page");
  });
}

export async function createClaimAction(_: FormState, f: FormData) {
  const user = await requireUser();
  return guard(async () => {
    const claim = await claims.createClaim(getDb(), user, str(f, "found"), str(f, "lost"), str(f, "details"));
    redirect(`/claims/${claim.id}`);
  });
}

export async function claimAction(_: FormState, f: FormData) {
  const user = await requireUser();
  return guard(async () => {
    const id = str(f, "id");
    const db = getDb();
    switch (str(f, "op")) {
      case "approve": await claims.approveClaim(db, user, id); break;
      case "close": await claims.closeClaim(db, user, id); break;
      case "extra": await claims.addExtraDetails(db, user, id, str(f, "text")); break;
      case "escalate": await claims.escalate(db, user, id); break;
      case "message": await claims.sendMessage(db, user, id, str(f, "text")); break;
      case "handed": await claims.markHanded(db, user, id); break;
      case "received": await claims.confirmReceived(db, user, id); break;
      case "rate": await claims.rateClaim(db, user, id, Number(str(f, "score"))); break;
      default: throw new AppError("פעולה לא מוכרת");
    }
    if (user.role === "admin") redirect("/admin");
    revalidatePath(`/claims/${id}`);
  });
}

export async function openNotificationAction(f: FormData) {
  const user = await requireUser();
  let href = "/notifications";
  try {
    href = await openNotification(getDb(), user, str(f, "id"));
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
  }
  redirect(href);
}

export async function markAllReadAction() {
  const user = await requireUser();
  await markAllRead(getDb(), user);
  revalidatePath("/", "layout");
}

export type AssistantResult = AssistantReply & {
  results: { id: string; label: string; description: string }[];
};

export async function assistantAction(state: AssistantState, message: string): Promise<AssistantResult> {
  const user = await requireUser();
  const result = await rulesAssistant.reply(
    { intent: state?.intent, draft: { ...state?.draft }, asking: state?.asking, misses: Number(state?.misses) || 0 },
    String(message).slice(0, 500), localToday(),
  );
  const { intent, draft } = result.state;
  let results: AssistantResult["results"] = [];
  if (result.next === "search" || result.next === "draft") {
    const type = intent === "found" ? "lost" : "found";
    const known = (v?: string) => (v && v !== "unknown" ? v : undefined);
    const broad = result.next === "draft"; // בטיוטה מציגים גם דיווחים דומים חלקית
    results = (await reports
      .searchReports(getDb(), user, {
        type, category: draft.category, color: known(draft.color), location: broad ? undefined : known(draft.location),
      }, 5))
      .filter((r) => r.owner_id !== user.id)
      .map((r) => ({
        id: r.id,
        label: [label(CATEGORIES, r.category), label(COLORS, r.color), label(LOCATIONS, r.location)].join(" · "),
        description: r.description,
      }));
    if (result.next === "search" && !results.length) {
      result.text = "לא מצאתי דיווח מתאים כרגע. אפשר לדווח על האובדן, ותישלח התראה כשיימצא פריט דומה.";
    }
  }
  return { ...result, results };
}
