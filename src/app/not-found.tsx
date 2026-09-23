import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center">
      <p className="text-primary text-sm font-semibold">404</p>
      <h1 className="mt-2 text-3xl font-semibold">We couldn&rsquo;t find that page</h1>
      <p className="text-fg-muted mt-2">It may have moved, or you may not have access to it.</p>
      <div className="mt-6 flex justify-center gap-3">
        <Link
          href="/schools"
          className="bg-primary text-on-primary hover:bg-primary-strong rounded-lg px-4 py-2 text-sm font-medium"
        >
          Browse schools
        </Link>
        <Link
          href="/"
          className="border-border-strong hover:bg-surface-muted rounded-lg border px-4 py-2 text-sm font-medium"
        >
          Home
        </Link>
      </div>
    </div>
  );
}
