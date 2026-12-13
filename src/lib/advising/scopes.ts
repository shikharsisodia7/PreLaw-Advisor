import { WHOLE_SCOPES, type ShareScope } from "@/db/schema/advising";

export type WholeScope = (typeof WHOLE_SCOPES)[number];
export type ItemScope = Exclude<ShareScope, WholeScope>;

export const ITEM_SCOPES = ["essay", "document"] as const satisfies readonly ItemScope[];

/**
 * Plain-language description of exactly what an advisor sees for each scope. The advisor
 * portal renders these fields and nothing else; keep this list and
 * `src/app/advisor-portal/students/[id]/page.tsx` in step.
 */
export const SCOPE_INFO: Record<ShareScope, { label: string; sees: string[]; notShown?: string }> =
  {
    profile: {
      label: "Profile",
      sees: [
        "The name on your applicant profile, undergraduate institution and graduation year",
        "Your majors and minors as you wrote them",
        "Your LSAC CAS GPA and self-reported GPA, if you entered them",
        "Preferred regions and states, areas of law and career settings you chose",
        "Program format preference, desired start year and estimated budget",
      ],
      notShown: "Your private profile notes are not shown.",
    },
    lsat: {
      label: "LSAT history",
      sees: [
        "Every LSAT attempt you entered, with official tests listed apart from practice, diagnostic and simulated tests",
        "Test dates, scores and attempt status (for example completed or cancelled)",
        "GRE, JD-Next and MPRE scores you entered, each listed as its own test",
        "Your LSAT target score and target test date, if you set them",
      ],
      notShown: "Notes you wrote on individual attempts are not shown.",
    },
    saved_schools: {
      label: "Saved schools",
      sees: ["The name of each school you saved and the status you gave it"],
      notShown: "Your notes on saved schools are not shown.",
    },
    applications: {
      label: "Applications & decisions",
      sees: [
        "Each application: school, cycle, full- or part-time track and status",
        "Whether it is early decision, and the submitted and completed dates",
        "Each decision you recorded: outcome and decision date",
        "How many checklist items are done for each application",
        "The progress counts listed under Progress counts",
      ],
      notShown: "Fees, deposits, scholarship offers and your application notes are not shown.",
    },
    deadlines: {
      label: "Deadlines",
      sees: ["The title and due date of each deadline on your calendar, and whether it is done"],
      notShown: "Your deadline notes are not shown.",
    },
    progress: {
      label: "Progress counts",
      sees: [
        "Counts only: applications, submitted applications, decisions, checklist items done, essays and final essays, and deadlines in the next 30 days",
      ],
      notShown: "No titles, school names or text.",
    },
    essay: {
      label: "Essay",
      sees: [
        "The essay's title, prompt and status, and its latest saved version (read only)",
        "Comments they write on a saved version, which you see in your essay editor and can mark resolved",
      ],
      notShown:
        "Earlier versions are not shown. If you stop sharing, they can no longer see or add comments; the comments stay with you.",
    },
    document: {
      label: "Document",
      sees: ["The document's title and type, and a download of the file itself"],
    },
  };

export function scopeLabel(scope: string): string {
  return (SCOPE_INFO as Record<string, { label: string }>)[scope]?.label ?? scope;
}

export function isWholeScope(s: string): s is WholeScope {
  return (WHOLE_SCOPES as readonly string[]).includes(s);
}

export type GrantKey = { scope: ShareScope; itemId: string | null };
export type ActiveGrant = GrantKey & { id: string };

const keyOf = (g: GrantKey) => `${g.scope}:${g.itemId ?? ""}`;

/**
 * Compare the student's current unrevoked grants for one advisor with what the sharing form
 * asks for. Returns the grants to create and the grant ids to revoke. Nothing is shared unless
 * it is in `desired`.
 */
export function diffGrants(
  current: ActiveGrant[],
  desired: GrantKey[],
): { grant: GrantKey[]; revoke: string[] } {
  const want = new Map(desired.map((d) => [keyOf(d), d]));
  const have = new Map(current.map((c) => [keyOf(c), c]));
  const grant = [...want.entries()].filter(([k]) => !have.has(k)).map(([, v]) => v);
  const revoke = [...have.entries()].filter(([k]) => !want.has(k)).map(([, v]) => v.id);
  return { grant, revoke };
}
