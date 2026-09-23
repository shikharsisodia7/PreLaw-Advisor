"use client";

import { Bookmark, BookmarkCheck } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toggleSavedSchool } from "@/server/actions/saved";
import { cn } from "@/lib/cn";

export function SaveButton({
  slug,
  initialSaved,
  signedIn,
  compact = false,
  schoolName,
}: {
  slug: string;
  initialSaved: boolean;
  signedIn: boolean;
  compact?: boolean;
  schoolName: string;
}) {
  const [saved, setSaved] = useState(initialSaved);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const pathname = usePathname();

  function onClick() {
    setError(null);
    if (!signedIn) {
      router.push(`/sign-in?next=${encodeURIComponent(pathname)}`);
      return;
    }
    start(async () => {
      const res = await toggleSavedSchool(slug);
      if (res.ok) setSaved(res.data.saved);
      else if (res.code === "unauthenticated")
        router.push(`/sign-in?next=${encodeURIComponent(pathname)}`);
      else setError(res.error);
    });
  }

  return (
    <span className="inline-flex flex-col items-start">
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        aria-pressed={saved}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-lg border text-sm font-medium transition-colors disabled:opacity-60",
          compact ? "h-8 px-2.5" : "h-10 px-3.5",
          saved
            ? "border-primary/40 bg-primary-soft text-primary-strong"
            : "border-border-strong bg-surface text-fg hover:bg-surface-muted",
        )}
      >
        {saved ? (
          <BookmarkCheck className="h-4 w-4" aria-hidden />
        ) : (
          <Bookmark className="h-4 w-4" aria-hidden />
        )}
        <span>{saved ? "Saved" : "Save"}</span>
        <span className="sr-only"> {schoolName}</span>
      </button>
      {error ? (
        <span role="alert" className="text-danger mt-1 text-xs">
          {error}
        </span>
      ) : null}
    </span>
  );
}
