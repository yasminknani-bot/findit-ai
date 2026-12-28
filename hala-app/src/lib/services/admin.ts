import type { Actor } from "@/lib/auth";
import type { Db } from "@/lib/db";
import { NotFound } from "@/lib/errors";
import type { Report } from "./reports";

function requireAdmin(actor: Actor) {
  if (actor.role !== "admin") throw new NotFound();
}

export async function suspendedReports(db: Db, actor: Actor) {
  requireAdmin(actor);
  return db.prepare("SELECT * FROM reports WHERE type='found' AND status='suspended' ORDER BY updated_at").all<Report>();
}

const percent = (part: number, whole: number) => (whole ? Math.round((100 * part) / whole) : null);

/** שעות בין שני זמנים שנשמרו כטקסט ISO. */
const hours = (a: string, b: string) => `extract(epoch FROM (${a}::timestamptz - ${b}::timestamptz)) / 3600`;

export async function metrics(db: Db, actor: Actor) {
  requireAdmin(actor);
  const one = async <T>(sql: string) => (await db.prepare(sql).get<T>()) as T;

  const lost = await one<{ total: number; returned: number }>(
    "SELECT count(*)::int total, count(*) FILTER (WHERE status='returned')::int returned FROM reports WHERE type='lost' AND status<>'cancelled'",
  );
  // שעות עד ההתאמה הראשונה: מפרסום דיווח האובדן, ומהרגע ששני הדיווחים קיימים.
  const timing = await one<{ matched: number; fast: number; fastBoth: number }>(`
    SELECT count(*)::int matched,
      count(*) FILTER (WHERE ${hours("first_match", "lost_at")} <= 24)::int fast,
      count(*) FILTER (WHERE ${hours("first_match", "greatest(lost_at, found_at)")} <= 24)::int "fastBoth"
    FROM (SELECT DISTINCT ON (m.lost_id) m.created_at first_match, l.created_at lost_at, f.created_at found_at
          FROM matches m JOIN reports l ON l.id=m.lost_id JOIN reports f ON f.id=m.found_id
          WHERE l.status<>'cancelled' ORDER BY m.lost_id, m.created_at) t`);
  const relevance = await one<{ rated: number; relevant: number }>(
    "SELECT count(relevant)::int rated, coalesce(sum(relevant),0)::int relevant FROM matches",
  );
  const rating = await one<{ avg: number | null; n: number }>("SELECT avg(score)::float8 avg, count(*)::int n FROM ratings");
  const back = await one<{ approved: number; fast: number }>(`
    SELECT count(*)::int approved,
      count(*) FILTER (WHERE received_at IS NOT NULL AND ${hours("received_at", "approved_at")} <= 72)::int fast
    FROM claims WHERE status IN ('approved','completed')`);

  return {
    lostTotal: lost.total,
    returnRate: percent(lost.returned, lost.total),
    matchWithin24h: percent(timing.fast, timing.matched),
    matchWithin24hBoth: percent(timing.fastBoth, timing.matched),
    unmatchedRate: percent(lost.total - timing.matched, lost.total),
    relevance: percent(relevance.relevant, relevance.rated),
    ratedMatches: relevance.rated,
    satisfaction: rating.avg === null ? null : Math.round(rating.avg * 10) / 10,
    ratings: rating.n,
    returnedWithin72h: percent(back.fast, back.approved),
  };
}
