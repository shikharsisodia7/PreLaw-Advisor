import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center">
      <p className="text-sm font-semibold text-primary">404</p>
      <h1 className="mt-2 text-3xl font-semibold">We couldn&rsquo;t find that page</h1>
      <p className="mt-2 text-fg-muted">It may have moved, or you may not have access to it.</p>
      <div className="mt-6 flex justify-center gap-3">
        <Link href="/schools" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:bg-primary-strong">
          Browse schools
        </Link>
        <Link href="/" className="rounded-lg border border-border-strong px-4 py-2 text-sm font-medium hover:bg-surface-muted">
          Home
        </Link>
      </div>
    </div>
  );
}
