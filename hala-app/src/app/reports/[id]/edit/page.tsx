import { notFound } from "next/navigation";
import { ReportForm } from "@/components/ReportForm";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { orNotFound } from "@/lib/page";
import { findReport } from "@/lib/services/reports";
import { localToday } from "@/lib/text";

export default async function EditReport({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const report = await orNotFound(() => findReport(getDb(), id));
  if (report.owner_id !== user.id || report.status !== "open") notFound();
  return (
    <div className="space-y-4">
      <h1>עריכת דיווח</h1>
      <ReportForm type={report.type} today={localToday()} values={report} id={report.id} />
    </div>
  );
}
