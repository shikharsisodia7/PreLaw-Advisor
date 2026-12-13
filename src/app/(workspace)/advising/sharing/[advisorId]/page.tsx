import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { WHOLE_SCOPES } from "@/db/schema/advising";
import { requireUser } from "@/lib/session";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { humanize } from "@/lib/status";
import { SCOPE_INFO, scopeLabel } from "@/lib/advising/scopes";
import { formatInZone } from "@/lib/advising/time";
import { revokeAllForAdvisor, revokeGrant, updateSharing } from "@/server/actions/advising";
import { getSharingForAdvisor, getSharingHistory } from "@/server/advising";
import { backWith, list, str } from "@/server/forms";

import { Eye, EyeOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { FlashMessage } from "@/components/ui/flash";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { DataTable, Td, Th } from "@/components/ui/table";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";

export const metadata: Metadata = { title: "Choose what to share" };
export const dynamic = "force-dynamic";

const ADVISOR_ID = /^[A-Za-z0-9_-]{1,200}$/;

async function onSave(fd: FormData) {
  "use server";
  const advisorId = str(fd, "advisorId");
  const path = `/advising/sharing/${encodeURIComponent(advisorId)}`;
  const res = await updateSharing({
    advisorId,
    scopes: list(fd, "scopes") as Array<(typeof WHOLE_SCOPES)[number]>,
    essays: list(fd, "essays"),
    documents: list(fd, "documents"),
  });
  backWith(path, res, "Sharing updated.");
}

async function onRevoke(fd: FormData) {
  "use server";
  const path = `/advising/sharing/${encodeURIComponent(str(fd, "advisorId"))}`;
  backWith(path, await revokeGrant({ grantId: str(fd, "grantId") }), "Revoked.");
}

async function onRevokeAll(fd: FormData) {
  "use server";
  const advisorId = str(fd, "advisorId");
  const path = `/advising/sharing/${encodeURIComponent(advisorId)}`;
  backWith(
    path,
    await revokeAllForAdvisor({ advisorId }),
    "You no longer share anything with this advisor.",
  );
}

export default async function AdvisorSharingPage({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ advisorId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const [{ advisorId: raw }, sp] = await Promise.all([params, searchParams]);
  const advisorId = decodeURIComponent(raw);
  if (!ADVISOR_ID.test(advisorId)) notFound();
  const user = await requireUser(`/advising/sharing/${raw}`);
  const data = await getSharingForAdvisor(user.id, advisorId);
  if (!data) notFound();
  const history = await getSharingHistory(user.id, advisorId);
  const { advisor, grants, essays, documents } = data;
  const whole = new Set(grants.filter((g) => !g.itemId).map((g) => g.scope));
  const items = new Set(grants.filter((g) => g.itemId).map((g) => g.itemId!));
  const titles = new Map([...essays, ...documents].map((i) => [i.id, i.title]));

  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section="Advising"
        title={`Sharing with ${advisor.displayName}`}
        description="Nothing is shared unless you check it here. Unchecking a box and saving revokes it immediately."
        actions={
          <Link href="/advising/sharing" className="link text-sm">
            All advisors
          </Link>
        }
      />
      <FlashMessage sp={sp} />

      <WorkspaceSection
        id="current"
        title="Shared right now"
        description={`Everything ${advisor.displayName} can see today. Revoking takes effect at once.`}
      >
        {grants.length ? (
          <>
            <DataTable caption={`Shared with ${advisor.displayName} right now`} captionHidden>
              <thead>
                <tr>
                  <Th>What</Th>
                  <Th>Shared since</Th>
                  <Th>
                    <span className="sr-only">Actions</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {grants.map((g) => {
                  const itemSuffix = g.itemId ? `: ${titles.get(g.itemId) ?? "Item"}` : "";
                  const what = `${scopeLabel(g.scope)}${itemSuffix}`;
                  return (
                    <tr key={g.id}>
                      <Td className="font-semibold">{what}</Td>
                      <Td className="whitespace-nowrap">
                        {formatInZone(g.grantedAt, DEFAULT_TIME_ZONE)}
                      </Td>
                      <Td className="text-right">
                        <form action={onRevoke}>
                          <input type="hidden" name="advisorId" value={advisorId} />
                          <input type="hidden" name="grantId" value={g.id} />
                          <SubmitButton size="sm" variant="secondary" pendingText="Revoking…">
                            Revoke<span className="sr-only"> {what}</span>
                          </SubmitButton>
                        </form>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </DataTable>
            <form action={onRevokeAll} className="mt-4">
              <input type="hidden" name="advisorId" value={advisorId} />
              <ConfirmSubmit
                message={`Stop sharing everything with ${advisor.displayName}? You will stay connected.`}
              >
                Stop sharing everything
              </ConfirmSubmit>
            </form>
          </>
        ) : (
          <p className="border-border bg-surface-muted flex items-center gap-2 rounded-md border px-4 py-3 text-sm">
            <EyeOff className="text-fg-muted h-4 w-4 shrink-0" aria-hidden />
            You share nothing with {advisor.displayName}. Check a category or item below to share
            it.
          </p>
        )}
      </WorkspaceSection>

      <form action={onSave} className="space-y-10">
        <input type="hidden" name="advisorId" value={advisorId} />
        <WorkspaceSection
          id="categories"
          title="Categories"
          description="Each category lists exactly what the advisor will see. Advisors can read only; they can never change your records."
        >
          <fieldset>
            <legend className="sr-only">Categories to share</legend>
            <ul className="space-y-2">
              {WHOLE_SCOPES.map((s) => {
                const info = SCOPE_INFO[s];
                return (
                  <li key={s}>
                    <label
                      className={`flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3.5 ${whole.has(s) ? "border-success/40 bg-success-soft/40" : "border-border hover:bg-surface-muted"}`}
                    >
                      <input
                        type="checkbox"
                        name="scopes"
                        value={s}
                        defaultChecked={whole.has(s)}
                        aria-describedby={`scope-${s}-d`}
                        className="border-border-strong mt-1 h-4 w-4 rounded accent-[var(--primary)]"
                      />
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-2 font-semibold">
                          {info.label}
                          {whole.has(s) ? (
                            <Badge
                              tone="success"
                              icon={<Eye className="h-3.5 w-3.5" aria-hidden />}
                            >
                              Shared
                            </Badge>
                          ) : (
                            <Badge icon={<EyeOff className="h-3.5 w-3.5" aria-hidden />}>
                              Not shared
                            </Badge>
                          )}
                        </span>
                        <span id={`scope-${s}-d`} className="text-fg-muted mt-1 block text-sm">
                          <span className="block">The advisor will see:</span>
                          <span className="mt-1 block">
                            {info.sees.map((line) => (
                              <span key={line} className="block">
                                · {line}
                              </span>
                            ))}
                          </span>
                          {info.notShown ? (
                            <span className="mt-1 block">{info.notShown}</span>
                          ) : null}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        </WorkspaceSection>

        <WorkspaceSection
          id="essays"
          title="Specific essays"
          description={`${SCOPE_INFO.essay.sees.join(". ")}. ${SCOPE_INFO.essay.notShown}`}
        >
          {essays.length ? (
            <fieldset>
              <legend className="sr-only">Essays to share</legend>
              <ul className="space-y-2">
                {essays.map((e) => (
                  <li key={e.id}>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="essays"
                        value={e.id}
                        defaultChecked={items.has(e.id)}
                        className="border-border-strong h-4 w-4 rounded accent-[var(--primary)]"
                      />
                      <span>
                        {e.title} <span className="text-fg-muted">({humanize(e.status)})</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          ) : (
            <p className="text-fg-muted text-sm">
              You have no essays yet.{" "}
              <Link href="/essays" className="link">
                Go to essays
              </Link>
            </p>
          )}
        </WorkspaceSection>

        <WorkspaceSection
          id="documents"
          title="Specific documents"
          description={`${SCOPE_INFO.document.sees[0]}.`}
        >
          {documents.length ? (
            <fieldset>
              <legend className="sr-only">Documents to share</legend>
              <ul className="space-y-2">
                {documents.map((d) => (
                  <li key={d.id}>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="documents"
                        value={d.id}
                        defaultChecked={items.has(d.id)}
                        className="border-border-strong h-4 w-4 rounded accent-[var(--primary)]"
                      />
                      <span>
                        {d.title} <span className="text-fg-muted">({humanize(d.kind)})</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          ) : (
            <p className="text-fg-muted text-sm">
              You have no documents yet.{" "}
              <Link href="/documents" className="link">
                Go to documents
              </Link>
            </p>
          )}
        </WorkspaceSection>

        <div className="bg-surface border-border sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-t px-4 py-4 sm:-mx-7 sm:px-7 lg:-mx-9 lg:px-9">
          <SubmitButton>Save sharing choices</SubmitButton>
          <p className="t-meta">Only what is checked will be shared with {advisor.displayName}.</p>
        </div>
      </form>

      <WorkspaceSection id="history" title={`History with ${advisor.displayName}`}>
        {history.length ? (
          <DataTable caption={`Sharing history with ${advisor.displayName}`} captionHidden>
            <thead>
              <tr>
                <Th>When</Th>
                <Th>What</Th>
                <Th>Change</Th>
              </tr>
            </thead>
            <tbody>
              {history.map((e) => (
                <tr key={e.id}>
                  <Td className="whitespace-nowrap">
                    {formatInZone(e.createdAt, DEFAULT_TIME_ZONE)}
                  </Td>
                  <Td>
                    {scopeLabel(e.scope)}
                    {e.itemTitle ? `: ${e.itemTitle}` : ""}
                  </Td>
                  <Td>
                    <Badge tone={e.event === "granted" ? "success" : "neutral"}>
                      {e.event === "granted" ? "Shared" : "Revoked"}
                    </Badge>
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <p className="text-fg-muted text-sm">No sharing changes yet.</p>
        )}
      </WorkspaceSection>
    </div>
  );
}
