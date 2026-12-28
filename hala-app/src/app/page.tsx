import Link from "next/link";
import { ReportCard } from "@/components/ReportCard";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { searchReports } from "@/lib/services/reports";

export default async function Home() {
  const user = await requireUser();
  const latest = await searchReports(getDb(), user, { type: "found" }, 5);
  return (
    <div className="space-y-6">
      <h1>שלום {user.display_name}, מה קרה?</h1>
      <div className="grid grid-cols-2 gap-3">
        <Link href="/reports/new?type=lost" className="btn min-h-24 bg-lost text-lg text-white hover:opacity-90">איבדתי חפץ</Link>
        <Link href="/reports/new?type=found" className="btn min-h-24 bg-brand text-lg text-white hover:bg-brand-dark">מצאתי חפץ</Link>
      </div>
      <Link href="/assistant" className="btn-plain w-full">לספר לעוזר החכם במילים שלך</Link>
      <section className="space-y-3">
        <h2>נמצאו לאחרונה</h2>
        {latest.length ? latest.map((r) => <ReportCard key={r.id} report={r} />) : <p className="text-muted">עדיין אין דיווחים על חפצים שנמצאו.</p>}
        <Link href="/search" className="font-semibold underline">לכל הדיווחים</Link>
      </section>
    </div>
  );
}
