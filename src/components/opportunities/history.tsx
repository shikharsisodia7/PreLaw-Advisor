import {
  REVIEW_ACTION_LABELS,
  VERIFICATION_RESULT_LABELS,
  labelOf,
} from "@/lib/opportunities/labels";

type ActionRow = {
  id: string;
  action: string;
  fromStatus: string | null;
  toStatus: string | null;
  note: string | null;
  diff: Record<string, unknown>;
  createdAt: Date;
  actor: string | null;
};

const when = (d: Date) => d.toISOString().replace("T", " ").slice(0, 16) + " UTC";

/** Field-by-field changes (`{ field: { from, to } }`), collapsed by default unless `open`. */
export function DiffList({
  diff,
  open,
}: Readonly<{ diff: Record<string, unknown>; open?: boolean }>) {
  const entries = Object.entries(diff).filter(
    ([, v]) => v && typeof v === "object" && "to" in (v as object),
  );
  if (!entries.length) return null;
  return (
    <details className="mt-1" open={open}>
      <summary className="text-fg-muted cursor-pointer text-xs font-semibold">
        {entries.length} field{entries.length === 1 ? "" : "s"} changed
      </summary>
      <dl className="mt-1 grid gap-x-3 gap-y-0.5 text-xs sm:grid-cols-[10rem_minmax(0,1fr)]">
        {entries.map(([k, v]) => {
          const d = v as { from: unknown; to: unknown };
          return (
            <div key={k} className="contents">
              <dt className="text-fg-muted">{k}</dt>
              <dd className="break-words">
                {JSON.stringify(d.from) ?? "null"} → {JSON.stringify(d.to) ?? "null"}
              </dd>
            </div>
          );
        })}
      </dl>
    </details>
  );
}

/** Append-only review history (newest first). */
export function ReviewHistory({ rows }: Readonly<{ rows: ActionRow[] }>) {
  if (!rows.length) return <p className="text-fg-muted text-sm">No review actions yet.</p>;
  return (
    <ol className="divide-border border-border divide-y border-y text-sm">
      {rows.map((r) => (
        <li key={r.id} className="py-2.5">
          <p>
            <span className="font-semibold">{labelOf(REVIEW_ACTION_LABELS, r.action)}</span>
            {r.fromStatus || r.toStatus ? (
              <span className="text-fg-muted">
                {" "}
                ({r.fromStatus ?? "—"} → {r.toStatus ?? "—"})
              </span>
            ) : null}
          </p>
          <p className="t-meta">
            {when(r.createdAt)} · {r.actor ?? "automated job"}
          </p>
          {r.note ? <p className="mt-1 whitespace-pre-wrap">{r.note}</p> : null}
          <DiffList diff={r.diff} />
        </li>
      ))}
    </ol>
  );
}

type VerificationRow = {
  v: {
    id: string;
    checkedAt: Date;
    method: string;
    httpStatus: number | null;
    result: string;
    note: string | null;
  };
  actor: string | null;
};

export function VerificationHistory({ rows }: Readonly<{ rows: VerificationRow[] }>) {
  if (!rows.length) return <p className="text-fg-muted text-sm">No checks recorded yet.</p>;
  return (
    <ol className="divide-border border-border divide-y border-y text-sm">
      {rows.map(({ v, actor }) => (
        <li key={v.id} className="py-2.5">
          <p>
            <span className="font-semibold">{labelOf(VERIFICATION_RESULT_LABELS, v.result)}</span>{" "}
            <span className="text-fg-muted">
              · {v.method === "manual" ? "Manual check" : "Automated fetch"}
              {v.httpStatus ? ` · HTTP ${v.httpStatus}` : ""}
            </span>
          </p>
          <p className="t-meta">
            {when(v.checkedAt)} · {actor ?? "automated job"}
          </p>
          {v.note ? <p className="mt-1 whitespace-pre-wrap">{v.note}</p> : null}
        </li>
      ))}
    </ol>
  );
}
