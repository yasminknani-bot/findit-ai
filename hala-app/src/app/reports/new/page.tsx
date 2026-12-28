import Link from "next/link";
import { ReportForm } from "@/components/ReportForm";
import { requireUser } from "@/lib/auth/session";
import { localToday } from "@/lib/text";

type Params = Record<string, string | string[] | undefined>;

export default async function NewReport({ searchParams }: { searchParams: Promise<Params> }) {
  await requireUser();
  const p = await searchParams;
  const get = (k: string) => (typeof p[k] === "string" ? p[k] : undefined);
  const type = get("type");

  if (type !== "lost" && type !== "found") {
    return (
      <div className="space-y-4">
        <h1>דיווח חדש</h1>
        <div className="grid grid-cols-2 gap-3">
          <Link href="/reports/new?type=lost" className="btn-plain">איבדתי</Link>
          <Link href="/reports/new?type=found" className="btn-plain">מצאתי</Link>
        </div>
      </div>
    );
  }
  const claimFor = get("claimFor");
  return (
    <div className="space-y-4">
      <h1>{type === "lost" ? "דיווח על חפץ שאבד" : "דיווח על חפץ שנמצא"}</h1>
      {claimFor && <p>כדי להגיש תביעה צריך דיווח קצר על האובדן. אחרי השמירה תוחזר לחפץ שנמצא.</p>}
      <ReportForm
        type={type} today={localToday()} claimFor={claimFor}
        values={{
          category: get("category"), color: get("color"), location: get("location"),
          date: get("date"), description: get("description"),
        }}
      />
    </div>
  );
}
