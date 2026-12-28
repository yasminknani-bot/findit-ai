import Link from "next/link";
import { ReportCard } from "@/components/ReportCard";
import { requireUser } from "@/lib/auth/session";
import { CATEGORIES, CLAIM_STATUSES, label } from "@/lib/constants";
import { getDb } from "@/lib/db";
import { myClaims } from "@/lib/services/claims";
import { findReport, myReports } from "@/lib/services/reports";

export default async function My() {
  const user = await requireUser();
  const db = getDb();
  const reports = await myReports(db, user);
  const claims = await myClaims(db, user);
  const foundOf = new Map(await Promise.all(claims.map(async (c) => [c.id, await findReport(db, c.found_id)] as const)));
  return (
    <div className="space-y-6">
      <h1>הדיווחים שלי</h1>
      <Link href="/reports/new" className="btn-primary w-full">דיווח חדש</Link>
      {!reports.length && <p className="text-muted">עדיין לא פרסמת דיווחים.</p>}
      <div className="space-y-3">{reports.map((r) => <ReportCard key={r.id} report={r} />)}</div>
      {claims.length > 0 && (
        <section className="space-y-2">
          <h2>התביעות שלי</h2>
          {claims.map((c) => (
            <Link key={c.id} href={`/claims/${c.id}`} className="btn-plain w-full">
              {label(CATEGORIES, foundOf.get(c.id)!.category)}: {CLAIM_STATUSES[c.status]}
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}
