import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  FileText,
  PenLine,
  Users,
  Bookmark,
  RefreshCcw,
} from "lucide-react";
import { formatDateOnly, relativeLabel, todayIn, urgency } from "@/lib/deadlines";
import { requireUser } from "@/lib/session";
import { humanize, toneForStatus } from "@/lib/status";
import { dashboardData, listApplications } from "@/server/workspace-queries";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

function Section({
  title,
  icon,
  href,
  linkText,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  href: string;
  linkText: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col">
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            {icon}
            {title}
          </span>
        }
        as="h2"
        action={
          <Link
            href={href}
            className="text-primary inline-flex items-center gap-1 text-sm font-medium hover:underline"
          >
            {linkText} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        }
      />
      <div className="flex-1">{children}</div>
    </Card>
  );
}

export default async function DashboardPage() {
  const user = await requireUser("/dashboard");
  const today = todayIn();
  const [d, apps] = await Promise.all([dashboardData(user.id, today), listApplications(user.id)]);
  const incomplete = apps.filter((a) => ["planning", "in_progress"].includes(a.status));
  const next = d.deadlines[0] ?? null;
  const nextItem = d.openItems[0] ?? null;
  const firstName = (user.name || "").split(" ")[0];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">
            {firstName ? `Welcome back, ${firstName}` : "Your dashboard"}
          </h1>
          <p className="text-fg-muted mt-1 text-sm">
            Dates are shown in{" "}
            {Intl.DateTimeFormat().resolvedOptions().timeZone === "UTC"
              ? "Pacific time"
              : "your local calendar"}
            ; official deadlines without a published time show the date only.
          </p>
        </div>
        <ButtonLink href="/schools" variant="secondary">
          Browse schools
        </ButtonLink>
      </header>

      <Card className="border-primary/30 bg-primary-soft/40">
        <h2 className="text-lg font-semibold">What to work on next</h2>
        {next || nextItem ? (
          <ul className="mt-3 space-y-2 text-sm">
            {next ? (
              <li className="flex flex-wrap items-center gap-2">
                <CalendarDays className="text-primary h-4 w-4" aria-hidden />
                <span className="font-medium">{next.title}</span>
                {next.schoolName ? (
                  <span className="text-fg-muted">· {next.schoolName}</span>
                ) : null}
                <Badge
                  tone={
                    urgency(next.dueDate, today) === "this_week" ||
                    urgency(next.dueDate, today) === "today"
                      ? "danger"
                      : "warning"
                  }
                >
                  {relativeLabel(next.dueDate, today)} ·{" "}
                  {formatDateOnly(next.dueDate, { short: true })}
                </Badge>
              </li>
            ) : null}
            {nextItem ? (
              <li className="flex flex-wrap items-center gap-2">
                <FileText className="text-primary h-4 w-4" aria-hidden />
                <Link
                  href={`/applications/${nextItem.applicationId}`}
                  className="font-medium hover:underline"
                >
                  {nextItem.title}
                </Link>
                <span className="text-fg-muted">· {nextItem.schoolName}</span>
                <Badge tone={toneForStatus(nextItem.status)}>{humanize(nextItem.status)}</Badge>
              </li>
            ) : null}
          </ul>
        ) : (
          <p className="text-fg-muted mt-2 text-sm">
            Nothing urgent.{" "}
            <Link className="text-primary hover:underline" href="/schools">
              Save a few schools
            </Link>{" "}
            and start an application to build your plan.
          </p>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section
          title="Upcoming deadlines"
          icon={<CalendarDays className="text-fg-muted h-5 w-5" aria-hidden />}
          href="/deadlines"
          linkText="Calendar"
        >
          {d.deadlines.length ? (
            <ul className="divide-border divide-y text-sm">
              {d.deadlines.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{x.title}</span>
                    {x.schoolName ? (
                      <span className="text-fg-muted block truncate text-xs">{x.schoolName}</span>
                    ) : null}
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="num block">{formatDateOnly(x.dueDate, { short: true })}</span>
                    <span className="text-fg-muted text-xs">{relativeLabel(x.dueDate, today)}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No upcoming deadlines">
              Add deadlines or import official ones from an application.
            </EmptyState>
          )}
        </Section>

        <Section
          title="Incomplete applications"
          icon={<FileText className="text-fg-muted h-5 w-5" aria-hidden />}
          href="/applications"
          linkText="All applications"
        >
          {incomplete.length ? (
            <ul className="space-y-3 text-sm">
              {incomplete.map((a) => (
                <li key={a.id}>
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/applications/${a.id}`}
                      className="truncate font-medium hover:underline"
                    >
                      {a.schoolName}
                    </Link>
                    <span className="text-fg-muted text-xs">{a.progress.label}</span>
                  </div>
                  <div
                    className="bg-surface-muted mt-1 h-2 rounded-full"
                    role="progressbar"
                    aria-valuenow={a.progress.percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${a.schoolName} checklist completion`}
                  >
                    <div
                      className="bg-primary h-2 rounded-full"
                      style={{ width: `${a.progress.percent}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No applications in progress">
              Open any school page and choose “Add to my applications”.
            </EmptyState>
          )}
        </Section>

        <Section
          title="Outstanding recommendations"
          icon={<Users className="text-fg-muted h-5 w-5" aria-hidden />}
          href="/recommenders"
          linkText="Recommenders"
        >
          {d.recs.length ? (
            <ul className="divide-border divide-y text-sm">
              {d.recs.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="truncate">
                    <span className="font-medium">{r.name}</span>{" "}
                    <span className="text-fg-muted">
                      · {r.schools} school{r.schools === 1 ? "" : "s"}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    {r.targetDate ? (
                      <span className="num text-fg-muted text-xs">
                        target {formatDateOnly(r.targetDate, { short: true })}
                      </span>
                    ) : null}
                    <Badge tone={toneForStatus(r.status)}>{humanize(r.status)}</Badge>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No outstanding letters">
              Recommenders marked planned, requested or confirmed appear here.
            </EmptyState>
          )}
        </Section>

        <Section
          title="Essays in progress"
          icon={<PenLine className="text-fg-muted h-5 w-5" aria-hidden />}
          href="/essays"
          linkText="Essays"
        >
          {d.essays.length ? (
            <ul className="divide-border divide-y text-sm">
              {d.essays.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-2 py-2">
                  <Link href={`/essays/${e.id}`} className="truncate font-medium hover:underline">
                    {e.title}
                  </Link>
                  <Badge tone={toneForStatus(e.status)}>{humanize(e.status)}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No essays in progress">
              Start your personal statement in the essay workspace.
            </EmptyState>
          )}
        </Section>

        <Section
          title="Saved schools"
          icon={<Bookmark className="text-fg-muted h-5 w-5" aria-hidden />}
          href="/saved"
          linkText="Manage list"
        >
          {d.saved.length ? (
            <ul className="flex flex-wrap gap-2">
              {d.saved.slice(0, 12).map((s) => (
                <li key={s.id}>
                  <Link
                    href={`/schools/${s.slug}`}
                    className="border-border hover:bg-surface-muted inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm"
                  >
                    {s.name} <span className="text-fg-muted text-xs">· {humanize(s.status)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No saved schools">
              Use “Save” in the directory or on any school page.
            </EmptyState>
          )}
        </Section>

        <Section
          title="Recent data updates for your schools"
          icon={<RefreshCcw className="text-fg-muted h-5 w-5" aria-hidden />}
          href="/saved"
          linkText="Saved schools"
        >
          {d.changes.length ? (
            <ul className="divide-border divide-y text-sm">
              {d.changes.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                  <Link href={`/schools/${c.slug}`} className="truncate hover:underline">
                    {c.schoolName}: {humanize(c.entityTable)} —{" "}
                    {c.field === "__record__" ? "new record" : humanize(c.field)}
                  </Link>
                  <span className="text-fg-muted text-xs">
                    {new Date(c.reviewedAt ?? c.createdAt).toLocaleDateString("en-US")}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-fg-muted text-sm">
              No verified changes to official data for your saved schools since they were added.
            </p>
          )}
        </Section>
      </div>
    </div>
  );
}
