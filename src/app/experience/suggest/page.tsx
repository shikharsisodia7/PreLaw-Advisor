import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { suggestOpportunity } from "@/server/actions/opportunities";
import { backWith, str } from "@/server/forms";
import { PageMasthead } from "@/components/editorial/layout";
import { FlashMessage } from "@/components/ui/flash";
import { Field, Input, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Suggest an opportunity",
  robots: { index: false },
};

async function onSuggest(fd: FormData) {
  "use server";
  const res = await suggestOpportunity({
    url: str(fd, "url"),
    organization: str(fd, "organization"),
    title: str(fd, "title"),
    notes: str(fd, "notes"),
  });
  backWith(
    "/experience/suggest",
    res,
    "Thank you. A reviewer will read the official page before anything is listed.",
  );
}

export default async function SuggestPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  await requireUser("/experience/suggest");
  const sp = await searchParams;
  return (
    <div className="bg-band pb-24">
      <PageMasthead
        tone="sand"
        breadcrumbs={[
          { href: "/", label: "Home" },
          { href: "/experience", label: "Experience Finder" },
          { label: "Suggest an opportunity" },
        ]}
        title="Suggest an opportunity"
        lead="Send us the official page for an internship or program open to undergraduates. It goes to a reviewer; it is not listed until a person has read the page and checked the details."
      />
      <div className="page-x grid gap-10 pt-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section
          aria-labelledby="suggest-h"
          className="bg-surface border-border max-w-2xl rounded-lg border p-5 sm:p-7"
        >
          <h2 id="suggest-h" className="sr-only">
            Suggestion form
          </h2>
          <FlashMessage sp={sp} />
          <form action={onSuggest} className="space-y-5">
            <Field
              label="Link to the official page"
              htmlFor="url"
              required
              hint="The organization's own program or application page (https://…), not a social media post or job aggregator if you can avoid it."
            >
              <Input
                id="url"
                name="url"
                type="url"
                inputMode="url"
                required
                maxLength={1000}
                placeholder="https://"
              />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Organization (optional)" htmlFor="organization">
                <Input id="organization" name="organization" maxLength={200} />
              </Field>
              <Field label="Program name (optional)" htmlFor="title">
                <Input id="title" name="title" maxLength={200} />
              </Field>
            </div>
            <Field
              label="Anything we should know? (optional)"
              htmlFor="notes"
              hint="Please do not include personal information."
            >
              <Textarea id="notes" name="notes" maxLength={2000} rows={4} />
            </Field>
            <SubmitButton pendingText="Sending…">Send suggestion</SubmitButton>
          </form>
        </section>
        <aside className="text-fg-muted bg-surface border-border space-y-3 self-start rounded-lg border p-5 text-sm leading-relaxed">
          <h2 className="t-h3 text-fg text-lg">What happens next</h2>
          <ol className="list-decimal space-y-2 pl-5">
            <li>Your link enters the reviewers&rsquo; queue and is checked for duplicates.</li>
            <li>
              A reviewer reads the official page and records eligibility, deadline and where to
              apply, with the date they checked.
            </li>
            <li>An administrator publishes it. Suggestions are never published automatically.</li>
          </ol>
          <p>
            <Link className="link" href="/experience">
              Back to the Experience Finder
            </Link>
          </p>
        </aside>
      </div>
    </div>
  );
}
