import { ReportCard } from "@/components/ReportCard";
import { Select } from "@/components/ReportForm";
import { requireUser } from "@/lib/auth/session";
import { CATEGORIES, COLORS, LOCATIONS, TYPES } from "@/lib/constants";
import { getDb } from "@/lib/db";
import { searchReports, type Filters } from "@/lib/services/reports";

const KEYS = ["q", "type", "category", "color", "location", "from", "to"] as const;

export default async function Search({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const user = await requireUser();
  const p = await searchParams;
  const f: Filters = {};
  for (const k of KEYS) if (typeof p[k] === "string" && p[k]) f[k] = p[k];
  const results = await searchReports(getDb(), user, f);
  return (
    <div className="space-y-6">
      <h1>חיפוש דיווחים</h1>
      <form className="panel grid grid-cols-2 gap-3" key={JSON.stringify(f)}>
        <label className="col-span-2 block"><span className="mb-1 block font-semibold">מילים מהתיאור</span>
          <input name="q" defaultValue={f.q} className="field" /></label>
        <Select name="type" label="אבד / נמצא" options={TYPES} value={f.type} empty="הכול" required={false} />
        <Select name="category" label="סוג חפץ" options={CATEGORIES} value={f.category} empty="הכול" required={false} />
        <Select name="color" label="צבע" options={COLORS} value={f.color} empty="הכול" required={false} />
        <Select name="location" label="מיקום" options={LOCATIONS} value={f.location} empty="הכול" required={false} />
        <label className="block"><span className="mb-1 block font-semibold">מתאריך</span>
          <input type="date" name="from" defaultValue={f.from} className="field" /></label>
        <label className="block"><span className="mb-1 block font-semibold">עד תאריך</span>
          <input type="date" name="to" defaultValue={f.to} className="field" /></label>
        <button className="btn-primary col-span-2">חיפוש</button>
      </form>
      <section className="space-y-3">
        <h2>תוצאות</h2>
        <p role="status">{results.length ? `נמצאו ${results.length} דיווחים` : "לא נמצאו דיווחים. אפשר לנסות פחות סינונים."}</p>
        {results.map((r) => <ReportCard key={r.id} report={r} />)}
      </section>
    </div>
  );
}
