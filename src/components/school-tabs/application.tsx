import Link from "next/link";
import { currentCycle } from "@/lib/cycles";
import { admissionStatusNotice, humanize } from "@/lib/status";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { CreateApplicationForm } from "@/components/workspace/create-application-form";
import { SectionHeading, type TabProps } from "./shared";

export function ApplicationTab({ school, ctx, signedIn }: Readonly<TabProps>) {
  const cycle = currentCycle();
  const cycles = [cycle.label, `${cycle.entryYear}-${cycle.entryYear + 1}`];
  const notice = admissionStatusNotice(school.accreditationStatus);
  if (!signedIn) {
    return (
      <div className="border-border bg-surface max-w-xl rounded-xl border p-6">
        <h2 className="text-xl font-semibold">Track your application to {school.name}</h2>
        <p className="text-fg-muted mt-2 text-sm">
          Create a free account to build a checklist from the school&rsquo;s verified requirements,
          track essays, recommenders, deadlines, decisions and scholarship offers — all private to
          you.
        </p>
        <div className="mt-4 flex gap-2">
          <ButtonLink href={`/sign-up?next=/schools/${school.slug}?tab=application`}>
            Create account
          </ButtonLink>
          <ButtonLink
            variant="secondary"
            href={`/sign-in?next=/schools/${school.slug}?tab=application`}
          >
            Sign in
          </ButtonLink>
        </div>
      </div>
    );
  }
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section aria-labelledby="mine-h">
        <SectionHeading id="mine-h">Your applications to this school</SectionHeading>
        {ctx?.applications.length ? (
          <ul className="divide-border border-border bg-surface divide-y rounded-xl border">
            {ctx.applications.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span>
                  {a.cycleLabel} · {a.track === "part_time" ? "Part-time" : "Full-time"}{" "}
                  <Badge className="ml-1">{humanize(a.status)}</Badge>
                </span>
                <Link
                  href={`/applications/${a.id}`}
                  className="text-primary font-medium hover:underline"
                >
                  Open workspace →
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted text-sm">
            You haven&rsquo;t started an application to this school yet.
          </p>
        )}
      </section>
      <section aria-labelledby="new-h">
        <SectionHeading id="new-h">Start an application</SectionHeading>
        {notice ? (
          <p
            role="note"
            className="border-warning bg-warning-soft text-fg mb-4 rounded-md border px-4 py-3 text-sm"
          >
            {notice}
          </p>
        ) : null}
        <CreateApplicationForm
          slug={school.slug}
          cycles={cycles}
          partTimeAvailable={!!school.offersPartTime}
        />
        <p className="text-fg-muted mt-3 text-xs">
          PreLaw Advisor is a planning tool — it never submits anything to a law school. Checklist
          items are generated only from requirements verified against the school&rsquo;s official
          sources; you can add your own items too.
        </p>
      </section>
    </div>
  );
}
