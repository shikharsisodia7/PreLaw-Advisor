import Link from "next/link";
import type { Metadata } from "next";
import { DEFAULT_TIME_ZONE, formatDateOnly, todayIn } from "@/lib/deadlines";
import { requireReviewerPage } from "@/lib/opportunities/auth";
import { dateOfTimestamp } from "@/lib/opportunities/availability";
import { CHECK_RESULT_LABELS } from "@/lib/scholarships/labels";
import { STATUS_LABELS, STATUS_TONES } from "@/lib/scholarships/status";
import {
  adminScholarshipCounts,
  listScholarshipsForAdmin,
  type AdminScholarshipView,
} from "@/server/scholarships";
import { AdminHeader } from "@/components/admin/admin-ui";
import { FilterTabs, StatGrid } from "@/components/workspace/filter-tabs";
import { Badge } from "@/components/ui/badge";
import { DataTable, Td, Th } from "@/components/ui/table";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Scholarship records" };

const PATH = "/admin/scholarships";
const VIEWS: { key: AdminScholarshipView; label: string }[] = [
  { key: "attention", label: "Needs attention" },
  { key: "unverified", label: "Not listed" },
  { key: "all", label: "All records" },
];

type Row = Awaited<ReturnType<typeof listScholarshipsForAdmin>>[number];

/** " · 2 failures in a row", or nothing when the last check succeeded. */
function failureRun(n: number): string {
  if (n <= 0) return "";
  return n === 1 ? " · 1 failure in a row" : ` · ${n} failures in a row`;
}

function CheckCell({ r }: Readonly<{ r: Row }>) {
  if (!r.lastAutoCheckAt || !r.lastAutoCheckResult)
    return <span className="text-fg-muted">Never checked</span>;
  const bad = r.lastAutoCheckResult !== "confirmed";
  return (
    <>
      <Badge tone={bad ? "warning" : "success"}>{CHECK_RESULT_LABELS[r.lastAutoCheckResult]}</Badge>
      <span className="text-fg-muted block text-xs">
        {formatDateOnly(dateOfTimestamp(r.lastAutoCheckAt))}
        {failureRun(r.consecutiveCheckFailures)}
      </span>
    </>
  );
}

export default async function ScholarshipAdminPage({
  searchParams,
}: Readonly<{ searchParams: Promise<Record<string, string | undefined>> }>) {
  await requireReviewerPage(PATH);
  const sp = await searchParams;
  const view: AdminScholarshipView = VIEWS.some((v) => v.key === sp.view)
    ? (sp.view as AdminScholarshipView)
    : "attention";
  const today = todayIn(DEFAULT_TIME_ZONE);
  const [rows, counts] = await Promise.all([
    listScholarshipsForAdmin(view, today),
    adminScholarshipCounts(),
  ]);

  return (
    <div className="space-y-7">
      <AdminHeader
        section="Scholarship Finder"
        title="Scholarship records"
        description="Outside scholarships from the versioned seed (src/ingest/scholarships/seed.ts). Automatic checks and the expiry job only flag records; a reviewer confirms, withdraws or lists them. Run `npm run data:scholarships -- reverify` to re-fetch every page and `-- expire` to flag passed deadlines."
      />
      <StatGrid
        items={[
          { label: "Records", value: counts.total },
          { label: "Listed (verified)", value: counts.verified },
          { label: "Flagged for review", value: counts.needsReview },
          { label: "Failing checks", value: counts.failing },
          { label: "Page changed", value: counts.changed },
          { label: "Never checked", value: counts.neverChecked },
        ]}
      />
      <FilterTabs
        label="Records to show"
        items={VIEWS.map((v) => ({
          href: v.key === "attention" ? PATH : `${PATH}?view=${v.key}`,
          label: v.label,
          current: v.key === view,
        }))}
      />
      {rows.length === 0 ? (
        <p className="text-fg-muted text-sm">
          {view === "attention"
            ? "Nothing needs attention: no flagged records and no failing or changed pages."
            : "No records in this view."}
        </p>
      ) : (
        <DataTable caption={`${rows.length} scholarship records`} captionHidden={false}>
          <thead>
            <tr>
              <Th>Scholarship</Th>
              <Th>Listing</Th>
              <Th>Public status</Th>
              <Th>Last verified</Th>
              <Th>Last automatic check</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td>
                  <Link className="link font-semibold" href={`${PATH}/${r.id}`}>
                    {r.name}
                  </Link>
                  <span className="text-fg-muted block text-xs">{r.provider}</span>
                  {r.needsReview ? (
                    <span className="text-warning block text-xs">
                      Flagged: {r.needsReviewReason ?? "needs review"}
                    </span>
                  ) : null}
                </Td>
                <Td>
                  <Badge tone={r.verificationStatus === "verified" ? "success" : "warning"}>
                    {r.verificationStatus === "verified" ? "Listed" : "Not listed"}
                  </Badge>
                  {r.fetchMethod === "webfetch" ? (
                    <span className="text-fg-muted block text-xs">Read via WebFetch</span>
                  ) : null}
                </Td>
                <Td>
                  <Badge tone={STATUS_TONES[r.status]}>{STATUS_LABELS[r.status]}</Badge>
                </Td>
                <Td>
                  {r.lastVerifiedAt ? formatDateOnly(dateOfTimestamp(r.lastVerifiedAt)) : "Never"}
                </Td>
                <Td>
                  <CheckCell r={r} />
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
    </div>
  );
}
