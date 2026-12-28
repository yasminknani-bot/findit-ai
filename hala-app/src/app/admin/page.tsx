import Link from "next/link";
import { ReportCard } from "@/components/ReportCard";
import { requireAdmin } from "@/lib/auth/session";
import { CLAIM_STATUSES } from "@/lib/constants";
import { getDb } from "@/lib/db";
import { metrics, suspendedReports } from "@/lib/services/admin";
import { claimsOnFound } from "@/lib/services/claims";

export default async function Admin() {
  const user = await requireAdmin();
  const db = getDb();
  const m = await metrics(db, user);
  const suspended = await suspendedReports(db, user);
  const claimsBy = new Map(await Promise.all(suspended.map(async (r) => [r.id, await claimsOnFound(db, user, r.id)] as const)));
  const pct = (v: number | null) => (v === null ? "אין נתונים" : `${v}%`);
  const rows: [string, string, string][] = [
    ["שיעור החזרה (מדיווחי אובדן)", pct(m.returnRate), "50%"],
    ["התאמה תוך 24 שעות מדיווח האובדן (מבין מי שקיבלו התאמה)", pct(m.matchWithin24h), "100%"],
    ["התאמה תוך 24 שעות מרגע ששני הדיווחים קיימים", pct(m.matchWithin24hBoth), "100%"],
    ["דיווחי אובדן ללא התאמה", pct(m.unmatchedRate), "ללא יעד"],
    [`התאמות רלוונטיות (${m.ratedMatches} דורגו)`, pct(m.relevance), "75%"],
    [`שביעות רצון (${m.ratings} דירוגים)`, m.satisfaction === null ? "אין נתונים" : `${m.satisfaction} / 5`, "4 / 5"],
    ["החזרה תוך 72 שעות מאישור", pct(m.returnedWithin72h), "50%"],
  ];
  return (
    <div className="space-y-6">
      <h1>ניהול</h1>
      <section className="space-y-3">
        <h2>מחלוקות להכרעה</h2>
        {!suspended.length && <p className="text-muted">אין מחלוקות פתוחות.</p>}
        {suspended.map((r) => (
          <ReportCard key={r.id} report={r}>
            <ul className="mt-3 space-y-2">
              {(claimsBy.get(r.id) ?? []).map((c, i) => (
                <li key={c.id}><Link href={`/claims/${c.id}`} className="btn-plain w-full">תביעה {i + 1}: {CLAIM_STATUSES[c.status]}</Link></li>
              ))}
            </ul>
          </ReportCard>
        ))}
      </section>
      <section className="panel overflow-x-auto">
        <h2>מדדי הצלחה</h2>
        <p className="mb-3 text-sm text-muted">
          נתוני הדגמה מקומיים, אינם תוצאות פיילוט. מבוסס על {m.lostTotal} דיווחי אובדן.
        </p>
        <table className="w-full text-start">
          <thead><tr className="border-b border-line"><th className="py-2 text-start">מדד</th><th className="text-start">תוצאה</th><th className="text-start">יעד</th></tr></thead>
          <tbody>{rows.map(([label, value, goal]) => (
            <tr key={label} className="border-b border-line"><td className="py-2 pe-3">{label}</td><td className="font-bold">{value}</td><td>{goal}</td></tr>
          ))}</tbody>
        </table>
      </section>
    </div>
  );
}
