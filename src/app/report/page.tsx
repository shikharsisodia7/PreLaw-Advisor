import type { Metadata } from "next";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { lawSchools } from "@/db/schema";
import { ISSUE_CATEGORIES } from "@/db/schema/pilot";
import { getDb } from "@/lib/db/client";
import { ISSUE_CATEGORY_LABELS, ISSUE_SECTIONS } from "@/lib/issue-reports";
import { submitIssueReport } from "@/server/actions/issues";
import { PageMasthead } from "@/components/editorial/layout";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit";
import { FlashMessage } from "@/components/ui/flash";
import { publicQuery } from "@/lib/public-cache";

export const metadata: Metadata = {
  title: "Report an issue",
  description: "Tell PreLaw Advisor about a wrong figure, an outdated deadline or a broken page.",
};

/** When the form was rendered; the action refuses submissions made implausibly fast. */
function formStartedAt(): number {
  return Date.now();
}

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function ReportPage({ searchParams }: Readonly<{ searchParams: SP }>) {
  const sp = await searchParams;
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) as string | undefined;
  const schoolSlug = one("school")?.slice(0, 120) ?? "";
  const section = one("section") ?? "";
  const field = one("field")?.slice(0, 120) ?? "";
  const pagePath = one("page")?.slice(0, 500) ?? "";
  const category = one("category") ?? "";
  const sent = one("ok") === "1";
  const number = one("n");

  const schools = await publicQuery(
    getDb()
      .select({ slug: lawSchools.slug, name: lawSchools.name })
      .from(lawSchools)
      .where(eq(lawSchools.directoryStatus, "active"))
      .orderBy(asc(lawSchools.name)),
  );
  const school = schools.find((s) => s.slug === schoolSlug);
  const backHref = pagePath.startsWith("/") && !pagePath.startsWith("//") ? pagePath : null;

  return (
    <div className="pb-24">
      <PageMasthead
        tone="slate"
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "Report an issue" }]}
        title="Report an issue"
        lead="Seen a figure that looks wrong, a deadline that has changed, a missing clinic or a page that does not work? Tell us. A person checks every report against the official source before anything changes."
      />
      <div className="page-x grid gap-x-16 gap-y-10 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section aria-labelledby="report-form-heading" className="max-w-2xl">
          <h2 id="report-form-heading" className="sr-only">
            Report form
          </h2>
          {sent ? (
            <output className="border-success/30 bg-success-soft block rounded-lg border p-5">
              <p className="text-success font-semibold">
                Thank you. Your report{number ? ` (#${number})` : ""} was received.
              </p>
              <p className="text-fg mt-2 text-sm">
                It goes to the PreLaw Advisor review queue. Published figures change only after a
                reviewer confirms the correction on the school&rsquo;s or the ABA&rsquo;s own page.
              </p>
              <p className="mt-4 flex flex-wrap gap-4 text-sm font-semibold">
                {backHref ? (
                  <Link className="underline underline-offset-4" href={backHref}>
                    Back to the page you were on
                  </Link>
                ) : null}
                <Link className="underline underline-offset-4" href="/report">
                  Report something else
                </Link>
              </p>
            </output>
          ) : (
            <>
              <FlashMessage sp={sp} />
              <p className="text-fg-muted mb-5 text-sm">
                Fields marked{" "}
                <span className="text-danger font-bold" aria-hidden>
                  *
                </span>
                <span className="sr-only">with an asterisk</span> are required.
              </p>
              <form action={submitIssueReport} className="space-y-5" noValidate={false}>
                <input type="hidden" name="startedAt" value={formStartedAt()} />
                <input type="hidden" name="pagePath" value={pagePath} />
                {/* Left empty by people; bots that fill every field are dropped. */}
                <div
                  aria-hidden="true"
                  className="absolute -left-[9999px] h-px w-px overflow-hidden"
                >
                  <label htmlFor="website">Leave this field empty</label>
                  <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
                </div>
                <Field label="What kind of problem is it?" htmlFor="category" required>
                  <Select id="category" name="category" required defaultValue={category}>
                    <option value="" disabled>
                      Choose one
                    </option>
                    {ISSUE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {ISSUE_CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Law school (if it is about one)" htmlFor="school">
                    <Select id="school" name="school" defaultValue={school?.slug ?? ""}>
                      <option value="">Not about one school</option>
                      {schools.map((s) => (
                        <option key={s.slug} value={s.slug}>
                          {s.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Section" htmlFor="section">
                    <Select
                      id="section"
                      name="section"
                      defaultValue={section in ISSUE_SECTIONS ? section : ""}
                    >
                      <option value="">Not sure</option>
                      {Object.entries(ISSUE_SECTIONS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <Field
                  label="Which figure or item?"
                  htmlFor="field"
                  hint="For example “Median LSAT, fall 2025” or “Environmental Law Clinic”."
                >
                  <Input id="field" name="field" maxLength={120} defaultValue={field} />
                </Field>
                <Field
                  label="What is wrong?"
                  htmlFor="description"
                  required
                  hint="Say what the page shows and what you expected. Please do not include personal information."
                >
                  <Textarea
                    id="description"
                    name="description"
                    required
                    minLength={10}
                    maxLength={4000}
                    rows={6}
                  />
                </Field>
                <Field
                  label="Official source link (optional)"
                  htmlFor="sourceUrl"
                  hint="A page on the school’s or the ABA’s own site that shows the correct information."
                >
                  <Input
                    id="sourceUrl"
                    name="sourceUrl"
                    type="url"
                    inputMode="url"
                    maxLength={1000}
                    placeholder="https://"
                  />
                </Field>
                <SubmitButton pendingText="Sending…">Send report</SubmitButton>
              </form>
            </>
          )}
        </section>
        <aside className="text-fg-muted border-border space-y-4 text-[0.9375rem] leading-relaxed lg:border-l lg:pl-10">
          <h2 className="t-h3 text-fg">What happens next</h2>
          <ol className="marker:text-primary list-decimal space-y-2 pl-5 marker:font-bold">
            <li>
              Your report enters the admin review queue with the page and section it is about.
            </li>
            <li>
              A reviewer opens the official source (the ABA disclosure or the school&rsquo;s own
              page) and checks the figure.
            </li>
            <li>
              If the source confirms a correction, the record is updated through the audited review
              process and the change history is kept. Otherwise the report is closed with a reason.
            </li>
          </ol>
          <p>
            No account or email address is needed. If you are signed in, the report is linked to
            your account so we can tell repeated reports apart; it is never shown publicly.
          </p>
        </aside>
      </div>
    </div>
  );
}
