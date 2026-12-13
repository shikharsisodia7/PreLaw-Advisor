import type { ReactNode } from "react";
import { formatInZone } from "@/lib/advising/time";
import { Badge } from "@/components/ui/badge";

export type EssayComment = {
  id: string;
  body: string;
  authorName: string;
  createdAt: Date;
  resolvedAt: Date | null;
  versionNumber: number;
};

/**
 * Advisor comments on an essay, newest first. Each one names the saved version it was made on,
 * and says so when that is no longer the latest version. Status is carried by text, not color.
 */
export function EssayCommentList({
  comments,
  latestVersion,
  tz,
  showAuthor = true,
  renderActions,
}: Readonly<{
  comments: readonly EssayComment[];
  latestVersion: number | null;
  tz: string;
  showAuthor?: boolean;
  /** Controls for one comment (the student's Resolve / Reopen button). */
  renderActions?: (c: EssayComment) => ReactNode;
}>) {
  return (
    <ul className="divide-border border-border divide-y border-y" aria-label="Advisor comments">
      {comments.map((c) => {
        const earlier = latestVersion !== null && c.versionNumber < latestVersion;
        return (
          <li key={c.id} className="grid gap-2 py-3 text-sm md:grid-cols-[1fr_auto]">
            <div className="min-w-0">
              <p className="t-meta flex flex-wrap items-center gap-x-2 gap-y-1">
                <Badge tone="info">On version {c.versionNumber}</Badge>
                {earlier ? <span>(an earlier version)</span> : null}
                {showAuthor ? (
                  <span className="text-fg font-semibold">{c.authorName || "An advisor"}</span>
                ) : null}
                <span>{formatInZone(c.createdAt, tz)}</span>
                {c.resolvedAt ? (
                  <Badge tone="success">Resolved {formatInZone(c.resolvedAt, tz)}</Badge>
                ) : (
                  <Badge tone="warning">Open</Badge>
                )}
              </p>
              <p className="mt-1.5 break-words whitespace-pre-line">{c.body}</p>
            </div>
            {renderActions ? (
              <div className="flex items-start gap-2">{renderActions(c)}</div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
