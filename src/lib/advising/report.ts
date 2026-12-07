import { WHOLE_SCOPES } from "@/db/schema/advising";
import { APPLICATION_STATUSES, humanize } from "@/lib/status";
import { csvField } from "./csv";
import { APPOINTMENT_STATUS, APPOINTMENT_STATUSES, REPORT_METRICS } from "./labels";
import { SCOPE_INFO } from "./scopes";
import {
  LSAT_BANDS,
  SUPPRESSED_LABEL,
  type SuppressedCell,
  lsatBand,
  suppressGroup,
} from "./suppression";

/** One aggregate value: the number of distinct students in a bucket (null = already hidden). */
export type RawMetric = { metric: string; bucket: string; students: number | null };
export type ReportMetric = keyof typeof REPORT_METRICS;
export type ReportSection = { metric: ReportMetric; title: string; cells: SuppressedCell[] };

const BUCKETS: Record<ReportMetric, Array<{ bucket: string; label: string }>> = {
  students: [{ bucket: "active", label: "Active connections" }],
  sharing: WHOLE_SCOPES.map((s) => ({ bucket: s, label: SCOPE_INFO[s].label })),
  lsat_band: LSAT_BANDS.map((b) => ({ bucket: b.key, label: b.label })),
  application_status: APPLICATION_STATUSES.map((s) => ({ bucket: s, label: humanize(s) })),
  appointments: APPOINTMENT_STATUSES.map((s) => ({
    bucket: s,
    label: APPOINTMENT_STATUS[s].label,
  })),
};

/**
 * Raw distinct-student counts → report sections with small cells suppressed. A bucket that is
 * missing from `raw` counts as zero and is hidden like any other small cell, so the report never
 * shows which groups are empty.
 */
export function buildReport(raw: RawMetric[]): ReportSection[] {
  const get = (metric: string, bucket: string) => {
    const r = raw.find((x) => x.metric === metric && x.bucket === bucket);
    return r ? r.students : 0;
  };
  const totals: Partial<Record<ReportMetric, number | null>> = {
    sharing: get("students", "active"),
    lsat_band: get("sharing", "lsat"),
  };
  return (Object.keys(BUCKETS) as ReportMetric[]).map((metric) => ({
    metric,
    title: REPORT_METRICS[metric],
    cells: suppressGroup(
      BUCKETS[metric].map((b) => ({ ...b, count: get(metric, b.bucket) })),
      metric in totals ? { total: totals[metric] } : {},
    ),
  }));
}

/** The aggregate table as CSV. Only suppressed aggregates; never names or ids. */
export function reportCsv(sections: ReportSection[]): string {
  const lines = [["Measure", "Category", "Students"].map(csvField).join(",")];
  for (const s of sections)
    for (const c of s.cells)
      lines.push(
        [s.title, c.label, c.hidden || c.count === null ? SUPPRESSED_LABEL : c.count]
          .map(csvField)
          .join(","),
      );
  return lines.join("\r\n") + "\r\n";
}

export type CohortInput = {
  activeStudentIds: string[];
  grants: Array<{ studentId: string; scope: string; itemId: string | null }>;
  lsatScores: Array<{
    userId: string;
    test: string;
    lsatScore: number | null;
    attemptKind: string;
    attemptStatus: string;
    isPlanned: boolean;
  }>;
  applications: Array<{ userId: string; status: string }>;
  appointments: Array<{ studentId: string; status: string }>;
};

/**
 * Distinct-student counts for one advisor's cohort, computed only from rows the advisor could
 * already read under RLS. Rows for anyone outside `activeStudentIds` (including the advisor's
 * own workspace rows) are ignored, as are LSAT and application rows for students who have not
 * granted that scope.
 */
export function cohortMetrics(input: CohortInput): RawMetric[] {
  const active = new Set(input.activeStudentIds);
  const out: RawMetric[] = [{ metric: "students", bucket: "active", students: active.size }];
  const sharing = new Map<string, Set<string>>();
  for (const g of input.grants) {
    if (!active.has(g.studentId) || g.itemId !== null) continue;
    if (!sharing.has(g.scope)) sharing.set(g.scope, new Set());
    sharing.get(g.scope)!.add(g.studentId);
  }
  for (const [scope, set] of sharing)
    out.push({ metric: "sharing", bucket: scope, students: set.size });

  const lsatSharers = sharing.get("lsat") ?? new Set<string>();
  const best = new Map<string, number | null>([...lsatSharers].map((id) => [id, null]));
  for (const s of input.lsatScores) {
    if (!lsatSharers.has(s.userId)) continue;
    if (
      s.test !== "lsat" ||
      s.attemptKind !== "official" ||
      s.attemptStatus !== "completed" ||
      s.isPlanned ||
      s.lsatScore === null
    )
      continue;
    const cur = best.get(s.userId) ?? null;
    if (cur === null || s.lsatScore > cur) best.set(s.userId, s.lsatScore);
  }
  out.push(
    ...countBy(
      [...best.entries()].map(([id, b]) => [id, lsatBand(b)]),
      "lsat_band",
    ),
  );

  const appSharers = sharing.get("applications") ?? new Set<string>();
  out.push(
    ...countBy(
      input.applications.filter((a) => appSharers.has(a.userId)).map((a) => [a.userId, a.status]),
      "application_status",
    ),
  );
  out.push(
    ...countBy(
      input.appointments.filter((a) => active.has(a.studentId)).map((a) => [a.studentId, a.status]),
      "appointments",
    ),
  );
  return out;
}

function countBy(pairs: Array<[string, string]>, metric: string): RawMetric[] {
  const m = new Map<string, Set<string>>();
  for (const [id, bucket] of pairs) {
    if (!m.has(bucket)) m.set(bucket, new Set());
    m.get(bucket)!.add(id);
  }
  return [...m.entries()].map(([bucket, set]) => ({ metric, bucket, students: set.size }));
}
