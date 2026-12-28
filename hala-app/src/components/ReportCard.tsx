import Link from "next/link";
import { CATEGORIES, COLORS, label, LOCATIONS, REPORT_STATUSES, TYPES } from "@/lib/constants";
import type { Report } from "@/lib/services/reports";
import { formatDate } from "@/lib/text";

export function TypeBadge({ type }: { type: Report["type"] }) {
  return (
    <span className={`rounded px-2 py-0.5 text-sm font-bold ${type === "lost" ? "bg-lost-soft text-lost" : "bg-brand-soft text-brand-dark"}`}>
      {TYPES[type]}
    </span>
  );
}

export function ReportCard({ report, href, children }: { report: Report; href?: string; children?: React.ReactNode }) {
  return (
    <article className={`tag tag-${report.type}`}>
      <div className="flex flex-wrap items-center gap-2">
        <TypeBadge type={report.type} />
        <h3 className="font-bold">
          <Link href={href ?? `/reports/${report.id}`} className="underline">
            {label(CATEGORIES, report.category)}{report.color !== "unknown" && `, ${label(COLORS, report.color)}`}
          </Link>
        </h3>
        <span className="ms-auto text-sm text-muted">{REPORT_STATUSES[report.status]}</span>
      </div>
      <p className="mt-2 break-words">{report.description}</p>
      <p className="mt-1 text-sm text-muted">{label(LOCATIONS, report.location)} · {formatDate(report.date)}</p>
      {children}
    </article>
  );
}
