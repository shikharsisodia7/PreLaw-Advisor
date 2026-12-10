import type { Metadata } from "next";
import Link from "next/link";
import { asc } from "drizzle-orm";
import { applicantActivities, applicantProfiles } from "@/db/schema";
import { dateRange, RESUME_SECTIONS, sortActivities } from "@/lib/activities/categories";
import { withUserScope } from "@/lib/db/user-scope";
import { requireUser } from "@/lib/session";
import { PrintButton } from "@/components/lsat/print-button";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Résumé view" };
export const dynamic = "force-dynamic";

/**
 * A plain, print-ready résumé assembled from the student's own profile and activities. It
 * prints without the portal chrome; "Save as PDF" in the print dialog exports it.
 */
export default async function ResumePage() {
  const user = await requireUser("/activities/resume");
  const { profile, rows } = await withUserScope(user.id, async (tx) => ({
    profile:
      (
        await tx
          .select({
            fullName: applicantProfiles.fullName,
            institution: applicantProfiles.undergraduateInstitution,
            major: applicantProfiles.undergraduateMajor,
            graduationYear: applicantProfiles.graduationYear,
          })
          .from(applicantProfiles)
          .limit(1)
      )[0] ?? null,
    rows: sortActivities(
      (
        await tx.select().from(applicantActivities).orderBy(asc(applicantActivities.sortOrder))
      ).filter((r) => r.includeOnResume),
    ),
  }));
  const name = profile?.fullName || user.name || "";

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="t-meta">
          <Link href="/activities" className="hover:underline">
            Activities & experience
          </Link>{" "}
          / <span className="text-fg font-semibold">Résumé view</span>
        </nav>
        {rows.length ? <PrintButton /> : null}
      </div>
      <p className="no-print text-fg-muted max-w-3xl text-[0.9375rem]">
        Built only from what you entered. Edit wording on the{" "}
        <Link href="/activities" className="link">
          activities page
        </Link>{" "}
        and your name and education on your{" "}
        <Link href="/profile" className="link">
          profile
        </Link>
        . Check it against each school&rsquo;s résumé instructions before you upload it anywhere.
      </p>

      {rows.length ? (
        <article className="border-border print-plain mx-auto max-w-[50rem] rounded-lg border bg-white px-8 py-10 text-[#1f1f1f] sm:px-12">
          <header className="border-b border-[#1f1f1f] pb-3 text-center">
            <h1 className="text-[1.75rem] font-bold tracking-tight">{name || "Your name"}</h1>
            <p className="mt-1 text-sm">{user.email}</p>
          </header>
          {profile?.institution ? (
            <section aria-labelledby="r-edu" className="mt-5">
              <h2
                id="r-edu"
                className="border-b border-[#9a9a9a] pb-1 text-sm font-bold tracking-[0.12em] uppercase"
              >
                Education
              </h2>
              <div className="mt-2 flex flex-wrap justify-between gap-x-4 text-[0.9375rem]">
                <p>
                  <span className="font-bold">{profile.institution}</span>
                  {profile.major ? `, ${profile.major}` : ""}
                </p>
                {profile.graduationYear ? <p>Expected {profile.graduationYear}</p> : null}
              </div>
            </section>
          ) : null}
          {RESUME_SECTIONS.map((sec) => {
            const items = rows.filter((r) => sec.categories.includes(r.category));
            if (!items.length) return null;
            const id = `r-${sec.categories[0]}`;
            return (
              <section key={sec.heading} aria-labelledby={id} className="mt-5">
                <h2
                  id={id}
                  className="border-b border-[#9a9a9a] pb-1 text-sm font-bold tracking-[0.12em] uppercase"
                >
                  {sec.heading}
                </h2>
                <ul className="mt-2 space-y-3">
                  {items.map((a) => (
                    <li key={a.id} className="break-inside-avoid text-[0.9375rem]">
                      <div className="flex flex-wrap justify-between gap-x-4">
                        <p>
                          <span className="font-bold">{a.organization || a.title}</span>
                          {a.location ? `, ${a.location}` : ""}
                        </p>
                        <p className="num">{dateRange(a)}</p>
                      </div>
                      {a.organization ? <p className="italic">{a.title}</p> : null}
                      {a.description ? (
                        <p className="mt-1 whitespace-pre-line">{a.description}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </article>
      ) : (
        <EmptyState
          title="Nothing to show yet"
          action={
            <Link href="/activities" className="link font-semibold">
              Add activities
            </Link>
          }
        >
          Activities you mark &ldquo;Include on my résumé&rdquo; appear here.
        </EmptyState>
      )}
    </div>
  );
}
