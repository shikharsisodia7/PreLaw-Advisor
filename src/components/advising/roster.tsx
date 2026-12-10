import Link from "next/link";
import { ConfirmSubmit } from "@/components/ui/submit";
import { DataTable, Td, Th } from "@/components/ui/table";
import { formatDayInZone } from "@/lib/advising/time";
import { ScopeChips } from "./advising-ui";

type Rel = { id: string; studentId: string; respondedAt: Date | null; createdAt: Date };

/**
 * Connected students and what each one shares with this advisor. Names and emails come only from
 * students with an open relationship (resolved on the server, under the advisor's RLS scope).
 */
export function RosterTable({
  rows,
  names,
  scopesFor,
  tz,
  onEnd,
  flush = false,
}: Readonly<{
  rows: Rel[];
  names: Map<string, { name: string; email: string }>;
  scopesFor: (studentId: string) => string[];
  tz: string;
  /** Server action that ends a relationship (relationshipId, op=end). */
  onEnd: (fd: FormData) => Promise<void>;
  /** Inside a flush Panel: drop the outer borders and pad the first and last cells. */
  flush?: boolean;
}>) {
  const name = (id: string) => names.get(id)?.name ?? "Student";
  return (
    <DataTable
      caption="Connected students and what each one shares with you"
      captionHidden
      className={flush ? "border-y-0" : undefined}
    >
      <thead>
        <tr>
          <Th className={flush ? "pl-5 sm:pl-6" : undefined}>Student</Th>
          <Th>Shares with you</Th>
          <Th>Connected</Th>
          <Th className={flush ? "pr-5 sm:pr-6" : undefined}>
            <span className="sr-only">Actions</span>
          </Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className="hover:bg-surface-muted">
            <Td className={flush ? "pl-5 sm:pl-6" : undefined}>
              <Link
                className="hover:text-primary font-semibold hover:underline"
                href={`/advisor-portal/students/${encodeURIComponent(r.studentId)}`}
              >
                {name(r.studentId)}
              </Link>
              <div className="t-meta">{names.get(r.studentId)?.email}</div>
            </Td>
            <Td>
              <ScopeChips scopes={scopesFor(r.studentId)} />
            </Td>
            <Td className="whitespace-nowrap">
              {formatDayInZone(r.respondedAt ?? r.createdAt, tz)}
            </Td>
            <Td className={flush ? "pr-5 text-right sm:pr-6" : "text-right"}>
              <form action={onEnd}>
                <input type="hidden" name="relationshipId" value={r.id} />
                <input type="hidden" name="op" value="end" />
                <ConfirmSubmit
                  variant="ghost"
                  message={`End your connection with ${name(r.studentId)}? Everything they share with you will be revoked.`}
                >
                  End<span className="sr-only"> connection with {name(r.studentId)}</span>
                </ConfirmSubmit>
              </form>
            </Td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}
