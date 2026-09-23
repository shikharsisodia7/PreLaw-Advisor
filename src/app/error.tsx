"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Page error", error.digest ?? "");
  }, [error]);
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center">
      <h1 className="text-3xl font-semibold">Something went wrong</h1>
      <p className="mt-2 text-fg-muted">We couldn&rsquo;t load this page. Your data is safe; please try again.</p>
      {error.digest ? <p className="mt-2 text-xs text-fg-muted">Reference: {error.digest}</p> : null}
      <button onClick={reset} className="mt-6 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:bg-primary-strong">
        Try again
      </button>
    </div>
  );
}
