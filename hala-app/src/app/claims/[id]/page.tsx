import Link from "next/link";
import { claimAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { ReportCard } from "@/components/ReportCard";
import { requireUser } from "@/lib/auth/session";
import { CLAIM_STATUSES } from "@/lib/constants";
import { getDb } from "@/lib/db";
import { orNotFound } from "@/lib/page";
import { claimsOnFound, viewClaim } from "@/lib/services/claims";
import { visiblePhotoId } from "@/lib/services/photos";
import { formatTime } from "@/lib/text";

export default async function ClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const db = getDb();
  const { claim, found, lost, role, messages, rating } = await orNotFound(() => viewClaim(db, user, id));
  const rivals = (await claimsOnFound(db, user, found.id)).filter((c) => c.id !== id && c.status === "disputed");
  const foundPhoto = await visiblePhotoId(db, user, found.id);
  const lostPhoto = await visiblePhotoId(db, user, lost.id);

  const judge = role === "admin" || (role === "finder" && found.status === "verifying");
  const undecided = claim.status === "pending" || claim.status === "disputed";
  const ready = role === "admin" || claim.status === "pending" || (!!claim.extra_details && rivals.every((c) => c.extra_details));
  const canClose = (undecided || claim.status === "approved") && !claim.handed_at && (role !== "finder" || found.status !== "suspended");

  const op = (name: string, label: string, style: string, confirm?: string) => (
    <ActionForm action={claimAction} hidden={{ id, op: name }} confirm={confirm}>
      <button className={`${style} w-full`}>{label}</button>
    </ActionForm>
  );

  return (
    <div className="space-y-6">
      <h1>תביעת בעלות</h1>
      <p className="rounded-lg bg-brand-soft p-3 font-semibold" role="status">סטטוס: {CLAIM_STATUSES[claim.status]}</p>
      {found.status === "suspended" && undecided && <p className="rounded-lg bg-warn-soft p-3">ההחזרה מושהית עד להכרעת האחראי על אבידות ומציאות.</p>}

      <section className="space-y-3">
        <ReportCard report={found}><Photo id={foundPhoto} alt="החפץ שנמצא" /></ReportCard>
        <ReportCard report={lost}><Photo id={lostPhoto} alt="החפץ שאבד" /></ReportCard>
      </section>

      <section className="panel space-y-2">
        <h2>פרטים מזהים שמסר התובע</h2>
        <p className="break-words whitespace-pre-wrap">{claim.details}</p>
        {claim.extra_details && <><h3 className="font-bold">פרטים נוספים</h3><p className="break-words whitespace-pre-wrap">{claim.extra_details}</p></>}
      </section>

      {role === "claimant" && claim.status === "disputed" && !claim.extra_details && (
        <ActionForm action={claimAction} hidden={{ id, op: "extra" }} className="panel space-y-3">
          <h2>יש טוען נוסף לבעלות</h2>
          <label className="block"><span className="mb-1 block font-semibold">פרטים מזהים נוספים</span>
            <textarea name="text" required minLength={5} maxLength={1000} rows={3} className="field" /></label>
          <button className="btn-primary w-full">שליחת הפרטים</button>
        </ActionForm>
      )}

      {undecided && judge && (
        <section className="panel space-y-3">
          <h2>בדיקת הבעלות</h2>
          <p>יש להשוות את הפרטים לחפץ עצמו. המערכת אינה קובעת מי הבעלים.</p>
          {rivals.length > 0 && (
            <ul className="list-disc ps-5">{rivals.map((c) => <li key={c.id}><Link className="underline" href={`/claims/${c.id}`}>תביעה נוספת על החפץ</Link></li>)}</ul>
          )}
          {ready
            ? op("approve", "הפרטים תואמים – אישור", "btn-primary", "לאשר את הבעלות? תביעות אחרות יידחו.")
            : <p className="rounded-lg bg-warn-soft p-3">ממתינים לפרטים נוספים מכל הטוענים לבעלות.</p>}
          {op("close", "הפרטים אינם תואמים – דחייה", "btn-danger", "לדחות את התביעה?")}
          {role === "finder" && claim.status === "disputed" && op("escalate", "אי אפשר להכריע – העברה לאחראי", "btn-plain", "להשהות ולהעביר לאחראי?")}
        </section>
      )}

      {claim.status === "approved" && role !== "admin" && (
        <section className="panel space-y-3">
          <h2>תיאום ההחזרה</h2>
          <p>מומלץ להיפגש במקום ציבורי בקמפוס בשעות היום, למשל בספרייה או בקפיטריה.</p>
          {role === "finder" && !claim.handed_at && op("handed", "מסרתי את החפץ", "btn-primary", "לסמן שהחפץ נמסר?")}
          {role === "finder" && claim.handed_at && <p>ממתינים שהבעלים יאשר קבלה.</p>}
          {role === "claimant" && (claim.handed_at
            ? op("received", "קיבלתי את החפץ", "btn-primary")
            : <p>אחרי המסירה המוצא יסמן זאת, ואז אפשר לאשר קבלה.</p>)}
        </section>
      )}

      {(claim.status === "approved" || claim.status === "completed") && role !== "admin" && (
        <section className="panel space-y-3">
          <h2>הודעות</h2>
          {!messages.length && <p className="text-muted">אין הודעות עדיין.</p>}
          <ol className="space-y-2">
            {messages.map((m) => (
              <li key={m.id} className={`w-fit max-w-[85%] rounded-lg p-3 ${m.sender_id === user.id ? "bg-brand-soft" : "ms-auto bg-paper"}`}>
                <p className="break-words whitespace-pre-wrap">{m.body}</p>
                <p className="text-xs text-muted">{m.sender_id === user.id ? "אני" : "הצד השני"} · {formatTime(m.created_at)}</p>
              </li>
            ))}
          </ol>
          {claim.status === "approved" && (
            <ActionForm key={messages.length} action={claimAction} hidden={{ id, op: "message" }} className="flex flex-wrap gap-2">
              <input name="text" required maxLength={1000} aria-label="הודעה חדשה" className="field min-w-0 flex-1" />
              <button className="btn-primary">שליחה</button>
            </ActionForm>
          )}
        </section>
      )}

      {claim.status === "completed" && role !== "admin" && (
        <section className="panel">
          <h2>דירוג</h2>
          {rating ? <p>תודה! הדירוג שלך: {rating} מתוך 5</p> : (
            <ActionForm action={claimAction} hidden={{ id, op: "rate" }} className="mt-2 flex flex-wrap items-center gap-2">
              <span className="w-full">עד כמה היית מרוצה מהשימוש באפליקציה?</span>
              {[1, 2, 3, 4, 5].map((n) => <button key={n} name="score" value={n} aria-label={`${n} מתוך 5`} className="btn-plain">{n}</button>)}
            </ActionForm>
          )}
        </section>
      )}

      {canClose && role === "claimant" && op("close", "ביטול התביעה", "btn-danger", "לבטל את התביעה? לא ניתן לתבוע שוב את החפץ הזה.")}
      {canClose && role === "finder" && claim.status === "approved" && op("close", "ביטול האישור", "btn-danger", "לבטל את האישור ולפתוח מחדש את הדיווח?")}
    </div>
  );
}

function Photo({ id, alt }: { id: string | null; alt: string }) {
  if (!id) return null;
  // eslint-disable-next-line @next/next/no-img-element -- התמונה מוגשת רק אחרי בדיקת הרשאה
  return <img src={`/api/photos/${id}`} alt={alt} className="mt-3 max-h-60 rounded-lg" />;
}
