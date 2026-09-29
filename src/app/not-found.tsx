import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="page-x py-20 sm:py-28">
      <div className="border-rule max-w-2xl border-t-2 pt-6">
        <p className="t-eyebrow text-primary">Page not found</p>
        <h1 className="t-h1 mt-3">We couldn&rsquo;t find that page</h1>
        <p className="t-lead text-fg-muted mt-5">
          It may have moved, or you may not have access to it.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink href="/schools">Browse law schools</ButtonLink>
          <ButtonLink href="/" variant="secondary">
            Go to the homepage
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
