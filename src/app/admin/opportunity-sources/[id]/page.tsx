import { notFound } from "next/navigation";
import { requireReviewerPage } from "@/lib/opportunities/auth";
import { sourceFromForm } from "@/lib/opportunities/form";
import { saveSource } from "@/server/actions/opportunities";
import { backWith } from "@/server/forms";
import { getSource } from "@/server/opportunities";
import {
  AUTOMATED_ACCESS_LABELS,
  SOURCE_TYPE_LABELS,
  authorityLabel,
  labelOf,
} from "@/lib/opportunities/labels";
import { safeExternalUrl } from "@/components/data/source";
import { FlashMessage } from "@/components/ui/flash";
import { SubmitButton } from "@/components/ui/submit";
import { SourceFields } from "@/components/opportunities/source-form";
import { AdminHeader } from "@/components/admin/admin-ui";

export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const when = (d: Date | null) =>
  d ? d.toISOString().replace("T", " ").slice(0, 16) + " UTC" : "Never";

function ExternalUrl({ url }: Readonly<{ url: string }>) {
  const href = safeExternalUrl(url);
  if (!href) return <span className="break-all">{url}</span>;
  return (
    <a className="link break-all" href={href} target="_blank" rel="noopener noreferrer nofollow">
      {url}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

export default async function SourceEditPage({
  params,
  searchParams,
}: Readonly<{
  params: Params;
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const { id } = await params;
  const { isAdmin } = await requireReviewerPage(`/admin/opportunity-sources/${id}`);
  if (!UUID.test(id)) notFound();
  const sp = await searchParams;
  const s = await getSource(id);
  if (!s) notFound();
  const sourceId = s.id;
  const self = `/admin/opportunity-sources/${s.id}`;

  async function onSave(fd: FormData) {
    "use server";
    backWith(self, await saveSource(sourceId, sourceFromForm(fd)), "Source updated.");
  }

  return (
    <div className="max-w-4xl space-y-8">
      <header>
        <AdminHeader
          section="Experience Finder · Source"
          title={s.organization}
          description={s.name}
          back={{ href: "/admin/opportunity-sources", label: "All sources" }}
        />
        <FlashMessage sp={sp} />
        <dl className="bg-surface-muted border-border [&_dt]:text-fg-muted grid gap-x-4 gap-y-1.5 rounded-lg border px-5 py-4 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]">
          <dt>Last checked</dt>
          <dd>{when(s.lastCheckedAt)}</dd>
          <dt>Last success</dt>
          <dd>{when(s.lastSuccessAt)}</dd>
          <dt>Last failure</dt>
          <dd>
            {when(s.lastFailureAt)}
            {s.lastFailureReason ? ` — ${s.lastFailureReason}` : ""}
          </dd>
          <dt>Failures in a row</dt>
          <dd>{s.consecutiveFailures}</dd>
        </dl>
      </header>
      {isAdmin ? (
        <>
          <form action={onSave} className="space-y-4">
            <SourceFields d={s} prefix="edit" />
            <SubmitButton>Save source</SubmitButton>
          </form>
          <p className="t-meta">
            Sources are never deleted (their history stays with the listings and candidates that
            cite them). Clear &ldquo;Active&rdquo; to stop watching one.
          </p>
        </>
      ) : (
        <section aria-labelledby="src-h" className="space-y-3">
          <h3 id="src-h" className="t-h3">
            Registry entry
          </h3>
          <p className="t-meta">
            Read-only. Only administrators can edit sources, because a source marked
            &ldquo;Allowed&rdquo; is fetched automatically.
          </p>
          <dl className="divide-border border-border divide-y border-y text-sm">
            {(
              [
                ["Official page URL", <ExternalUrl key="u" url={s.url} />],
                ["Type", labelOf(SOURCE_TYPE_LABELS, s.sourceType)],
                ["Authority", `${s.authorityLevel} — ${authorityLabel(s.authorityLevel)}`],
                ["Automated access", labelOf(AUTOMATED_ACCESS_LABELS, s.automatedAccess)],
                ["Check every", `${s.verificationFrequencyDays} days`],
                ["Terms / robots note", s.termsNote ?? "None"],
                ["Notes", s.notes ?? "None"],
                ["Active", s.active ? "Yes (included in discovery)" : "No"],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="grid gap-1 py-2 sm:grid-cols-[12rem_minmax(0,1fr)]">
                <dt className="text-fg-muted">{label}</dt>
                <dd className="break-words whitespace-pre-wrap">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}
