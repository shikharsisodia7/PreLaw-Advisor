import Link from "next/link";
import type { Metadata } from "next";
import { formatDateOnly } from "@/lib/deadlines";
import { requireReviewerPage } from "@/lib/opportunities/auth";
import { dateOfTimestamp } from "@/lib/opportunities/availability";
import { sourceFromForm } from "@/lib/opportunities/form";
import { AUTOMATED_ACCESS_LABELS, SOURCE_TYPE_LABELS, labelOf } from "@/lib/opportunities/labels";
import { saveSource } from "@/server/actions/opportunities";
import { backWith } from "@/server/forms";
import { listSources } from "@/server/opportunities";
import { safeExternalUrl } from "@/components/data/source";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { EmptyState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit";
import { DataTable, Td, Th } from "@/components/ui/table";
import { SourceFields } from "@/components/opportunities/source-form";
import { AdminHeader } from "@/components/admin/admin-ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Opportunity sources" };

const PATH = "/admin/opportunity-sources";

async function onCreate(fd: FormData) {
  "use server";
  backWith(PATH, await saveSource(null, sourceFromForm(fd)), "Source added.");
}

const day = (d: Date | null) => (d ? formatDateOnly(dateOfTimestamp(d), { short: true }) : "Never");

export default async function OpportunitySourcesPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const { isAdmin } = await requireReviewerPage(PATH);
  const sp = await searchParams;
  const sources = await listSources();
  return (
    <div className="space-y-10">
      <header>
        <AdminHeader
          section="Experience Finder"
          title="Opportunity source registry"
          description={
            <>
              Official program pages that discovery may watch. Discovery fetches only active sources
              marked &ldquo;Allowed&rdquo; (robots.txt is checked again on every fetch) and only
              creates review candidates. Sources marked disallowed or unknown are manual review
              only. <code>npm run data:opportunities -- discover</code>
            </>
          }
        />
        <FlashMessage sp={sp} />
        {!isAdmin ? (
          <p className="border-info/30 bg-info-soft text-info -mt-2 max-w-3xl rounded-md border px-3 py-2 text-sm">
            You have read-only access. Only administrators can add or edit sources, because a source
            marked &ldquo;Allowed&rdquo; is fetched automatically. Ask an administrator if a source
            needs to change.
          </p>
        ) : null}
      </header>

      <section aria-labelledby="list-h" className="space-y-3">
        <h2 id="list-h" className="t-h3 border-border border-b pb-2.5">
          Sources ({sources.length})
        </h2>
        {sources.length === 0 ? (
          <EmptyState title="No sources yet">
            An operator can run <code>npm run data:opportunities -- discover --seed-registry</code>{" "}
            to add the curated registry
            {isAdmin ? ", or you can add one below." : ", or an administrator can add one here."}
          </EmptyState>
        ) : (
          <DataTable caption="Registered opportunity sources" captionHidden>
            <thead>
              <tr>
                <Th>Source</Th>
                <Th>Type</Th>
                <Th>Authority</Th>
                <Th>Automated access</Th>
                <Th>Every</Th>
                <Th>Last success</Th>
                <Th>Last failure</Th>
              </tr>
            </thead>
            <tbody>
              {sources.map((s) => {
                const href = safeExternalUrl(s.url);
                return (
                  <tr key={s.id}>
                    <Td>
                      <Link className="link font-semibold" href={`${PATH}/${s.id}`}>
                        {s.organization}
                      </Link>
                      <span className="block text-xs">{s.name}</span>
                      {href ? (
                        <a
                          className="text-fg-muted block text-xs break-all underline-offset-4 hover:underline"
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                        >
                          {s.url}
                        </a>
                      ) : null}
                      {!s.active ? <Badge className="mt-1">Inactive</Badge> : null}
                    </Td>
                    <Td>{labelOf(SOURCE_TYPE_LABELS, s.sourceType)}</Td>
                    <Td className="num text-right">{s.authorityLevel}</Td>
                    <Td>{labelOf(AUTOMATED_ACCESS_LABELS, s.automatedAccess)}</Td>
                    <Td className="whitespace-nowrap">{s.verificationFrequencyDays} days</Td>
                    <Td className="whitespace-nowrap">{day(s.lastSuccessAt)}</Td>
                    <Td>
                      {s.lastFailureAt ? (
                        <>
                          <span className="whitespace-nowrap">{day(s.lastFailureAt)}</span>
                          <span className="text-fg-muted block text-xs">
                            {s.consecutiveFailures} in a row · {s.lastFailureReason}
                          </span>
                        </>
                      ) : (
                        "None"
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        )}
      </section>

      {isAdmin ? (
        <section aria-labelledby="add-h" className="max-w-3xl space-y-3">
          <div className="border-border border-b pb-2.5">
            <h2 id="add-h" className="t-h3">
              Add a source
            </h2>
          </div>
          <form action={onCreate} className="space-y-4">
            <SourceFields d={{}} prefix="new" />
            <SubmitButton size="sm">Add source</SubmitButton>
          </form>
        </section>
      ) : null}
    </div>
  );
}
