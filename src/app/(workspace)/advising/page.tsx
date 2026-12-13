import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { RELATIONSHIP_STATUS, ROLE_LABELS, labelOf } from "@/lib/advising/labels";
import { relationshipActions, type RelationshipAction } from "@/lib/advising/rules";
import { formatDayInZone } from "@/lib/advising/time";
import {
  connectByInviteCode,
  requestAdvisor,
  respondToRelationship,
} from "@/server/actions/advising";
import { getAdvisorDirectory, getStudentAdvisingOverview } from "@/server/advising";
import { backWith, str } from "@/server/forms";
import { ScopeChips, StatusBadge } from "@/components/advising/advising-ui";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Textarea } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { ConfirmSubmit, SubmitButton } from "@/components/ui/submit";
import { WorkspaceHeader, WorkspaceSection } from "@/components/workspace/page-header";
import { RelatedResources } from "@/components/resources/related-resources";

export const metadata: Metadata = { title: "My advisors" };
export const dynamic = "force-dynamic";

const ACTION_TEXT: Record<RelationshipAction, string> = {
  accept: "Accept",
  decline: "Decline",
  withdraw: "Withdraw request",
  end: "End connection",
};
const ACTION_DONE: Record<RelationshipAction, string> = {
  accept: "Connection accepted.",
  decline: "Request declined.",
  withdraw: "Request withdrawn.",
  end: "Connection ended. Everything you shared with this advisor was revoked.",
};

async function onConnect(fd: FormData) {
  "use server";
  const res = await connectByInviteCode({ code: str(fd, "code"), message: str(fd, "message") });
  backWith("/advising", res, "Request sent. Your advisor will see it in their portal.");
}

async function onRequest(fd: FormData) {
  "use server";
  const res = await requestAdvisor({
    advisorId: str(fd, "advisorId"),
    message: str(fd, "message"),
  });
  backWith("/advising", res, "Request sent. Your advisor will see it in their portal.");
}

async function onRespond(fd: FormData) {
  "use server";
  const op = str(fd, "op") as RelationshipAction;
  const res = await respondToRelationship({
    relationshipId: str(fd, "relationshipId"),
    action: op,
  });
  backWith("/advising", res, ACTION_DONE[op] ?? "Saved.");
}

type OpenRelationship = Awaited<
  ReturnType<typeof getStudentAdvisingOverview>
>["relationships"][number]["rel"];
type DirectoryAdvisor = Awaited<ReturnType<typeof getAdvisorDirectory>>[number];

/** When and how a pending or active connection started. */
function relationshipNote(rel: OpenRelationship): string {
  if (rel.status !== "pending") {
    return `Connected since ${formatDayInZone(rel.respondedAt ?? rel.createdAt, DEFAULT_TIME_ZONE)}.`;
  }
  if (rel.requestedBy === "student") {
    return `You sent this request on ${formatDayInZone(rel.createdAt, DEFAULT_TIME_ZONE)}. Waiting for the advisor to answer.`;
  }
  return `This advisor invited you on ${formatDayInZone(rel.createdAt, DEFAULT_TIME_ZONE)}.`;
}

function ConnectCell({ a, connected }: Readonly<{ a: DirectoryAdvisor; connected: boolean }>) {
  if (connected) {
    return <p className="t-meta">You already have a pending or active connection.</p>;
  }
  if (!a.acceptingStudents) {
    return <p className="t-meta">Not accepting new students right now.</p>;
  }
  return (
    <form action={onRequest} className="space-y-2">
      <input type="hidden" name="advisorId" value={a.userId} />
      <Field label="Message (optional)" htmlFor={`msg-${a.userId}`}>
        <Textarea id={`msg-${a.userId}`} name="message" maxLength={1000} rows={2} />
      </Field>
      <SubmitButton size="sm" variant="secondary" pendingText="Sending…">
        Request to connect
      </SubmitButton>
    </form>
  );
}

export default async function AdvisingPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const sp = await searchParams;
  const user = await requireUser("/advising");
  const [{ relationships, grants }, directory] = await Promise.all([
    getStudentAdvisingOverview(user.id),
    getAdvisorDirectory(user.id),
  ]);
  const open = relationships.filter((r) => r.rel.status === "pending" || r.rel.status === "active");
  const closed = relationships.filter(
    (r) => r.rel.status === "declined" || r.rel.status === "ended",
  );
  const openWith = new Set(open.map((r) => r.rel.advisorId));
  const scopesFor = (advisorId: string) =>
    grants.filter((g) => g.advisorId === advisorId).map((g) => g.scope);

  return (
    <div className="space-y-10">
      <WorkspaceHeader
        section="Advising"
        title="My advisors"
        description="Connect with a prelaw advisor at your school. Connecting shares nothing: you choose what each advisor can see, one category or item at a time, and you can stop sharing whenever you like."
      />
      <FlashMessage sp={sp} />

      <WorkspaceSection
        id="mine"
        title="Your connections"
        description="Pending requests and advisors you are connected with."
      >
        <p className="t-meta mb-3">
          If an advisor invited you, open the link they sent you. Invitations are not listed here.
        </p>
        {open.length ? (
          <ul className="divide-border border-border divide-y border-y">
            {open.map(({ rel, advisor }) => {
              const actions = relationshipActions(rel, "student");
              return (
                <li key={rel.id} className="grid gap-3 py-4 md:grid-cols-[1fr_auto]">
                  <div className="min-w-0 space-y-1.5">
                    <p className="flex flex-wrap items-center gap-2">
                      <strong className="font-semibold">
                        {advisor?.displayName ?? "Advisor no longer active"}
                      </strong>
                      <StatusBadge map={RELATIONSHIP_STATUS} value={rel.status} />
                    </p>
                    {advisor ? (
                      <p className="t-meta">
                        {labelOf(ROLE_LABELS, advisor.role)}
                        {advisor.title ? ` · ${advisor.title}` : ""}
                        {advisor.institution ? ` · ${advisor.institution}` : ""}
                      </p>
                    ) : null}
                    <p className="t-meta">{relationshipNote(rel)}</p>
                    {rel.status === "active" ? (
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-sm">
                        <span className="text-fg-muted">You share:</span>
                        <ScopeChips scopes={scopesFor(rel.advisorId)} empty="Nothing yet" />
                        <Link
                          href={`/advising/sharing/${encodeURIComponent(rel.advisorId)}`}
                          className="link"
                        >
                          Choose what to share
                        </Link>
                      </div>
                    ) : null}
                    {advisor?.contactEmail && rel.status === "active" ? (
                      <p className="text-sm">
                        Contact:{" "}
                        <a className="link" href={`mailto:${advisor.contactEmail}`}>
                          {advisor.contactEmail}
                        </a>
                      </p>
                    ) : null}
                  </div>
                  {actions.length ? (
                    <div className="flex flex-wrap items-start gap-2">
                      {actions.map((a) => (
                        <form key={a} action={onRespond}>
                          <input type="hidden" name="relationshipId" value={rel.id} />
                          <input type="hidden" name="op" value={a} />
                          {a === "end" ? (
                            <ConfirmSubmit message="End this connection? Everything you share with this advisor will be revoked.">
                              {ACTION_TEXT[a]}
                            </ConfirmSubmit>
                          ) : (
                            <SubmitButton
                              size="sm"
                              variant={a === "accept" ? "primary" : "secondary"}
                              pendingText="Working…"
                            >
                              {ACTION_TEXT[a]}
                            </SubmitButton>
                          )}
                        </form>
                      ))}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState title="No advisors yet">
            Connect with the invite code your advisor gave you, or choose an advisor from the
            directory below.
          </EmptyState>
        )}
      </WorkspaceSection>

      <WorkspaceSection
        id="connect"
        title="Connect with an invite code"
        description="Your advisor can give you a code of 8 to 16 letters and numbers."
      >
        <form action={onConnect} className="grid max-w-2xl gap-4">
          <Field label="Invite code" htmlFor="code" required>
            <Input
              id="code"
              name="code"
              required
              maxLength={40}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="max-w-xs font-mono uppercase"
            />
          </Field>
          <Field
            label="Message to the advisor (optional)"
            htmlFor="message"
            hint="Up to 1,000 characters."
          >
            <Textarea id="message" name="message" maxLength={1000} rows={3} />
          </Field>
          <div>
            <SubmitButton pendingText="Sending…">Send request</SubmitButton>
          </div>
        </form>
      </WorkspaceSection>

      <WorkspaceSection
        id="directory"
        title="Advisor directory"
        description="Advisors who chose to be listed. Sending a request shares nothing."
      >
        {directory.length ? (
          <ul className="divide-border border-border divide-y border-y">
            {directory.map((a) => (
              <li key={a.userId} className="grid gap-3 py-4 md:grid-cols-[1fr_20rem]">
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold">{a.displayName}</p>
                  <p className="t-meta">
                    {labelOf(ROLE_LABELS, a.role)}
                    {a.title ? ` · ${a.title}` : ""}
                    {a.institution ? ` · ${a.institution}` : ""}
                  </p>
                  {a.bio ? (
                    <p className="text-fg-muted text-sm whitespace-pre-line">{a.bio}</p>
                  ) : null}
                </div>
                <div>
                  <ConnectCell a={a} connected={openWith.has(a.userId)} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No advisors are listed">
            No advisor has chosen to appear in the directory yet. Ask your advisor for their invite
            code.
          </EmptyState>
        )}
      </WorkspaceSection>

      {closed.length ? (
        <WorkspaceSection id="past" title="Past connections">
          <ul className="divide-border border-border divide-y border-y text-sm">
            {closed.map(({ rel, advisor }) => (
              <li key={rel.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span>
                  {advisor?.displayName ?? "Advisor no longer active"}{" "}
                  <StatusBadge map={RELATIONSHIP_STATUS} value={rel.status} />
                </span>
                <span className="t-meta">
                  {formatDayInZone(rel.endedAt ?? rel.updatedAt, DEFAULT_TIME_ZONE)}
                </span>
              </li>
            ))}
          </ul>
          <p className="t-meta mt-2">
            A closed connection cannot be reopened. Send a new request to connect again; nothing is
            shared until you choose it again.
          </p>
        </WorkspaceSection>
      ) : null}

      <RelatedResources
        categories={["law_school_admissions", "personal_statements", "recommendations"]}
        title="Official resources to discuss with your advisor"
        audience="students"
      />
    </div>
  );
}
