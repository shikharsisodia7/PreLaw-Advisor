import Link from "next/link";
import { SAVED_SCHOLARSHIP_STATUS_LABELS } from "@/lib/scholarships/labels";
import { scholarshipTracking } from "@/lib/scholarships/tracking";
import type { SavedScholarshipRow } from "@/server/scholarships";
import { fmt } from "@/components/data/value";
import { DataTable, Td, TdNum, Th } from "@/components/ui/table";

type Row = SavedScholarshipRow & { name: string };

function withName(r: SavedScholarshipRow): Row {
  return { ...r, name: r.scholarship?.name ?? r.gone?.name ?? "Scholarship no longer listed" };
}

function NameCell({ r }: Readonly<{ r: Row }>) {
  return r.scholarship ? (
    <Link href={`/scholarships/${r.scholarship.slug}`} className="link font-semibold">
      {r.name}
    </Link>
  ) : (
    <span className="font-semibold">{r.name}</span>
  );
}

/**
 * The student's own scholarship tracking beside a cost scenario. Nothing here is added to the
 * estimate: an award counts only if the student enters it under Grants, and an application in
 * progress is never aid.
 */
export function TrackedScholarships({ rows }: Readonly<{ rows: SavedScholarshipRow[] }>) {
  const t = scholarshipTracking(rows.map(withName));
  if (!t.awarded.length && !t.inProgress.length) {
    return (
      <p className="text-fg-muted text-sm">
        You are not tracking any outside scholarships. Save ones you plan to apply for from the{" "}
        <Link href="/scholarships" className="link">
          Scholarship Finder
        </Link>
        .
      </p>
    );
  }
  return (
    <div className="space-y-4 text-sm">
      <p>
        From your{" "}
        <Link href="/saved-scholarships" className="link">
          Saved scholarships
        </Link>
        . They are your own tracking and are <strong className="font-semibold">not</strong> included
        in this estimate. If an award you won pays toward these years, add it under Grants when you
        edit the scenario.
      </p>
      {t.awarded.length ? (
        <DataTable caption="Outside scholarships you marked as awarded">
          <thead>
            <tr>
              <Th>Scholarship</Th>
              <Th className="text-right">Amount you recorded</Th>
            </tr>
          </thead>
          <tbody>
            {t.awarded.map((r) => (
              <tr key={r.id}>
                <Td>
                  <NameCell r={r} />
                  {r.awardNote ? <span className="t-meta block">{r.awardNote}</span> : null}
                </Td>
                <TdNum>
                  {r.awardAmountUsd === null ? (
                    <span className="text-fg-muted">Not entered</span>
                  ) : (
                    fmt.usd(r.awardAmountUsd)
                  )}
                </TdNum>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <Th scope="row">Total you entered</Th>
              <TdNum className="font-semibold">{fmt.usd(t.awardedTotal)}</TdNum>
            </tr>
          </tfoot>
        </DataTable>
      ) : null}
      {t.inProgress.length ? (
        <div>
          <p className="font-semibold">Applications in progress (not aid)</p>
          <ul className="divide-border border-border mt-2 divide-y rounded-lg border">
            {t.inProgress.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-2 px-4 py-2">
                <NameCell r={r} />
                <span className="text-fg-muted">{SAVED_SCHOLARSHIP_STATUS_LABELS[r.status]}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
