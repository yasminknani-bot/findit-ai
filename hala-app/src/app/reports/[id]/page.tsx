import Link from "next/link";
import { cancelReportAction, createClaimAction, rateMatchAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { ReportCard } from "@/components/ReportCard";
import { requireUser } from "@/lib/auth/session";
import { CATEGORIES, CLAIM_STATUSES, COLORS, label, LOCATIONS } from "@/lib/constants";
import { getDb } from "@/lib/db";
import { orNotFound } from "@/lib/page";
import { claimsOnFound, myClaimOn, myClaims } from "@/lib/services/claims";
import { visiblePhotoId } from "@/lib/services/photos";
import { matchesFor, myReports, viewReport, type Report } from "@/lib/services/reports";
import { formatDate } from "@/lib/text";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lost?: string; saved?: string }>;
};

export default async function ReportPage({ params, searchParams }: Props) {
  const user = await requireUser();
  const { id } = await params;
  const { lost, saved } = await searchParams;
  const db = getDb();
  const report = await orNotFound(() => viewReport(db, user, id));
  const mine = report.owner_id === user.id;
  const photo = await visiblePhotoId(db, user, id);
  const matches = mine ? await matchesFor(db, user, id) : [];
  const claims = report.type === "found"
    ? await claimsOnFound(db, user, id)
    : mine ? (await myClaims(db, user)).filter((c) => c.lost_id === id) : [];
  const canClaim = !mine && report.type === "found" && (report.status === "open" || report.status === "verifying");
  const existingClaim = canClaim ? await myClaimOn(db, user, id) : null;
  const openLosts = canClaim ? (await myReports(db, user)).filter((r) => r.type === "lost" && r.status === "open") : [];

  return (
    <div className="space-y-6">
      <h1>{label(CATEGORIES, report.category)}{report.color !== "unknown" && `, ${label(COLORS, report.color)}`}</h1>
      {saved && <p role="status" className="rounded-lg bg-brand-soft p-3 font-semibold">הדיווח נשמר. {matches.length ? "יש התאמות אפשריות למטה." : "נעדכן כשתימצא התאמה."}</p>}
      <ReportCard report={report}>
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element -- התמונה מוגשת רק אחרי בדיקת הרשאה
          <img src={`/api/photos/${photo}`} alt="תמונת החפץ" className="mt-3 max-h-80 rounded-lg" />
        )}
        {!photo && !mine && report.type === "found" && (
          <p className="mt-3 text-sm text-muted">אם צולמה תמונה, היא תוצג רק אחרי אישור הבעלות.</p>
        )}
      </ReportCard>

      {mine && report.status === "open" && (
        <div className="flex gap-3">
          <Link href={`/reports/${id}/edit`} className="btn-plain">עריכה</Link>
          <ActionForm action={cancelReportAction} hidden={{ id }} confirm="לבטל את הדיווח? אי אפשר לשחזר.">
            <button className="btn-danger">ביטול הדיווח</button>
          </ActionForm>
        </div>
      )}

      {claims.length > 0 && (
        <section className="space-y-2">
          <h2>תביעות בעלות</h2>
          <ul className="space-y-2">
            {claims.map((c, i) => (
              <li key={c.id}><Link href={`/claims/${c.id}`} className="btn-plain w-full">תביעה {i + 1}: {CLAIM_STATUSES[c.status]}</Link></li>
            ))}
          </ul>
        </section>
      )}

      {mine && report.status === "open" && (
        <section className="space-y-3">
          <h2>התאמות אפשריות</h2>
          {!matches.length && <p className="text-muted">אין התאמות כרגע. המערכת בודקת כל דיווח חדש.</p>}
          {matches.map((m) => (
            <ReportCard key={m.id} report={m.other} href={report.type === "lost" ? `/reports/${m.other.id}?lost=${id}` : undefined}>
              <p className="mt-2 text-sm font-semibold">מידת התאמה: {m.score}%</p>
              {report.type === "lost" && (
                <ActionForm action={rateMatchAction} hidden={{ id: m.id }} className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  <span>האם ההתאמה רלוונטית?</span>
                  <button name="relevant" value="1" aria-pressed={m.relevant === 1} className={`btn-plain ${m.relevant === 1 ? "!bg-brand-soft" : ""}`}>כן</button>
                  <button name="relevant" value="0" aria-pressed={m.relevant === 0} className={`btn-plain ${m.relevant === 0 ? "!bg-brand-soft" : ""}`}>לא</button>
                </ActionForm>
              )}
            </ReportCard>
          ))}
        </section>
      )}

      {canClaim && (
        <ClaimBox
          found={report} selected={lost}
          existing={existingClaim?.id}
          losts={openLosts}
        />
      )}
      {!mine && report.type === "lost" && report.status === "open" && (
        <Link href={`/reports/new?type=found&category=${report.category}&color=${report.color}`} className="btn-primary w-full">מצאתי חפץ כזה</Link>
      )}
    </div>
  );
}

function ClaimBox({ found, losts, selected, existing }: { found: Report; losts: Report[]; selected?: string; existing?: string }) {
  if (existing) return <Link href={`/claims/${existing}`} className="btn-primary w-full">לתביעה שהגשת</Link>;
  if (!losts.length) {
    const q = new URLSearchParams({ type: "lost", category: found.category, color: found.color, claimFor: found.id });
    return (
      <section className="panel space-y-3">
        <h2>החפץ שלך?</h2>
        <p>קודם ממלאים דיווח אובדן קצר, ואז עונים על שאלת אימות.</p>
        <Link href={`/reports/new?${q}`} className="btn-primary w-full">זה שלי – דיווח ותביעה</Link>
      </section>
    );
  }
  return (
    <ActionForm action={createClaimAction} hidden={{ found: found.id }} className="panel space-y-4">
      <h2>החפץ שלך?</h2>
      <label className="block">
        <span className="mb-1 block font-semibold">הדיווח שלך על האובדן</span>
        <select name="lost" required defaultValue={losts.some((l) => l.id === selected) ? selected : losts[0].id} className="field">
          {losts.map((l) => (
            <option key={l.id} value={l.id}>{label(CATEGORIES, l.category)}, {label(LOCATIONS, l.location)}, {formatDate(l.date)}</option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block font-semibold">סימנים מזהים שלא פורסמו</span>
        <textarea name="details" required minLength={5} maxLength={1000} rows={4} className="field" placeholder="למשל: מדבקה, שריטה, מה היה בפנים" />
        <span className="text-sm text-muted">רק המוצא יראה את הפרטים, והאחראי אם תהיה מחלוקת. לא לכתוב סיסמאות או מספרי אשראי.</span>
      </label>
      <button className="btn-primary w-full">שליחת תביעת בעלות</button>
    </ActionForm>
  );
}
