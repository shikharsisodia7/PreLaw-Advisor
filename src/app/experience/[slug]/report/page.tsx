import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ISSUE_CATEGORY_LABELS } from "@/lib/issue-reports";
import { submitIssueReport } from "@/server/actions/issues";
import { getPublishedOpportunity } from "@/server/opportunities";
import { PageMasthead } from "@/components/editorial/layout";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

/** Categories that make sense for a listing. */
const CATEGORIES = [
  "opportunity_closed",
  "opportunity_incorrect",
  "broken_source_link",
  "other",
] as const;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const o = await getPublishedOpportunity(slug);
  if (!o) notFound();
  return { title: `Report a problem — ${o.title}`, robots: { index: false } };
}

/** When the form was rendered; the action refuses submissions made implausibly fast. */
function formStartedAt(): number {
  return Date.now();
}

export default async function ReportOpportunityPage({
  params,
  searchParams,
}: Readonly<{
  params: Params;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}>) {
  const { slug } = await params;
  const sp = await searchParams;
  const o = await getPublishedOpportunity(slug);
  if (!o) notFound();
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) as string | undefined;
  const sent = one("ok") === "1";
  const number = one("n");
  const listingPath = `/experience/${o.slug}`;

  return (
    <div className="bg-band pb-24">
      <PageMasthead
        tone="sand"
        breadcrumbs={[
          { href: "/", label: "Home" },
          { href: "/experience", label: "Experience Finder" },
          { href: listingPath, label: o.title },
          { label: "Report a problem" },
        ]}
        title="Report a problem with this listing"
        lead={`${o.title} — ${o.organization}. Closed, changed or wrong? Tell us. A reviewer checks the organization's own page before anything changes.`}
      />
      <div className="page-x pt-10">
        <div className="bg-surface border-border max-w-2xl rounded-lg border p-5 sm:p-7">
          {sent ? (
            <output className="border-success/30 bg-success-soft block rounded-lg border p-5">
              <p className="text-success font-semibold">
                Thank you. Your report{number && /^\d+$/.test(number) ? ` (#${number})` : ""} was
                received.
              </p>
              <p className="text-fg mt-2 text-sm">
                A reviewer will compare the listing with the official page. Listings change only
                after that check.
              </p>
              <p className="mt-4 text-sm font-semibold">
                <Link className="underline underline-offset-4" href={listingPath}>
                  Back to the listing
                </Link>
              </p>
            </output>
          ) : (
            <>
              <FlashMessage sp={sp} />
              <form action={submitIssueReport} className="space-y-5">
                <input type="hidden" name="startedAt" value={formStartedAt()} />
                <input type="hidden" name="opportunity" value={o.slug} />
                <input type="hidden" name="section" value="experience" />
                <input type="hidden" name="pagePath" value={listingPath} />
                <input
                  type="hidden"
                  name="field"
                  value={`${o.organization}: ${o.title}`.slice(0, 120)}
                />
                {/* Left empty by people; bots that fill every field are dropped. */}
                <div
                  aria-hidden="true"
                  className="absolute -left-[9999px] h-px w-px overflow-hidden"
                >
                  <label htmlFor="website">Leave this field empty</label>
                  <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
                </div>
                <Field label="What is the problem?" htmlFor="category" required>
                  <Select
                    id="category"
                    name="category"
                    required
                    defaultValue={one("category") ?? ""}
                  >
                    <option value="" disabled>
                      Choose one
                    </option>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {ISSUE_CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field
                  label="What did you find?"
                  htmlFor="description"
                  required
                  hint="For example: the official page now says applications are closed. Please do not include personal information."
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
                  label="Official link that shows it (optional)"
                  htmlFor="sourceUrl"
                  hint="A page on the organization's own site."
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
        </div>
      </div>
    </div>
  );
}
