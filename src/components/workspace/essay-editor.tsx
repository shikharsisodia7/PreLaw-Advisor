"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { saveEssayVersion } from "@/server/actions/workspace";
import { Button } from "@/components/ui/button";
import { FormMessage, Input } from "@/components/ui/form";
import { cn } from "@/lib/cn";

type Version = { n: number; at: string; words: number; note: string | null; content: string };

export function EssayEditor({
  essayId,
  initial,
  wordLimit,
  characterLimit,
  pageLimit,
  versions,
}: {
  essayId: string;
  initial: string;
  wordLimit: number | null;
  characterLimit: number | null;
  pageLimit: number | null;
  versions: Version[];
}) {
  const draftKey = `pla-essay-draft-${essayId}`;
  const [text, setText] = useState(initial);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  // An unsaved draft kept in this browser (per-viewer convenience only); offered, never auto-applied.
  const storedDraft = useSyncExternalStore(
    (cb) => {
      window.addEventListener("storage", cb);
      return () => window.removeEventListener("storage", cb);
    },
    () => {
      try {
        return localStorage.getItem(draftKey);
      } catch {
        return null;
      }
    },
    () => null,
  );
  const [draftDismissed, setDraftDismissed] = useState(false);
  const offerDraft =
    !draftDismissed && storedDraft !== null && storedDraft !== initial && storedDraft !== text;

  useEffect(() => {
    try {
      if (text !== initial) localStorage.setItem(draftKey, text);
      else localStorage.removeItem(draftKey);
    } catch {
      /* storage unavailable */
    }
  }, [text, initial, draftKey]);

  const words = useMemo(() => (text.trim() ? text.trim().split(/\s+/).length : 0), [text]);
  const chars = text.length;
  const overWords = wordLimit !== null && words > wordLimit;
  const overChars = characterLimit !== null && chars > characterLimit;
  const dirty = text !== initial;

  function save() {
    setMsg(null);
    start(async () => {
      const res = await saveEssayVersion({ essayId, content: text, note });
      if (res.ok) {
        setNote("");
        setMsg({ tone: "success", text: `Saved as version ${res.data.versionNumber}.` });
        try {
          localStorage.removeItem(draftKey);
        } catch {
          /* ignore */
        }
        router.refresh();
      } else setMsg({ tone: "error", text: res.error });
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_16rem]">
      <div className="space-y-3">
        {offerDraft ? (
          <div
            role="status"
            className="border-info/25 bg-info-soft text-info flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm"
          >
            <span>You have unsaved changes from a previous visit in this browser.</span>
            <span className="flex gap-2">
              <button
                type="button"
                className="font-medium underline"
                onClick={() => {
                  setText(storedDraft!);
                  setDraftDismissed(true);
                }}
              >
                Restore draft
              </button>
              <button type="button" className="underline" onClick={() => setDraftDismissed(true)}>
                Dismiss
              </button>
            </span>
          </div>
        ) : null}
        <label htmlFor="essay-text" className="sr-only">
          Essay text
        </label>
        <textarea
          id="essay-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="border-border-strong bg-surface text-fg focus:border-primary focus:ring-primary/25 block min-h-[26rem] w-full rounded-xl border p-4 font-serif text-[1.02rem] leading-relaxed focus:ring-2 focus:outline-none"
          placeholder="Write or paste your draft…"
          maxLength={200000}
        />
        <div
          className="flex flex-wrap items-center justify-between gap-3 text-sm"
          aria-live="polite"
        >
          <span className={cn("num", overWords && "text-danger font-semibold")}>
            {words.toLocaleString()} words
            {wordLimit ? ` / ${wordLimit.toLocaleString()} limit` : ""}
          </span>
          <span className={cn("num", overChars && "text-danger font-semibold")}>
            {chars.toLocaleString()} characters
            {characterLimit ? ` / ${characterLimit.toLocaleString()}` : ""}
          </span>
          {pageLimit ? (
            <span className="text-fg-muted">
              Page limit: {pageLimit} (check formatting in your final document)
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-48 flex-1">
            <label htmlFor="version-note" className="text-fg-muted mb-1 block text-xs">
              Version note (optional)
            </label>
            <Input
              id="version-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={300}
              placeholder="e.g. tightened opening"
            />
          </div>
          <Button type="button" onClick={save} disabled={pending || !dirty}>
            {pending ? "Saving…" : dirty ? "Save version" : "No changes"}
          </Button>
        </div>
        {msg ? <FormMessage tone={msg.tone}>{msg.text}</FormMessage> : null}
        {dirty ? (
          <p className="text-fg-muted text-xs">
            Unsaved changes are kept in this browser until you save a version.
          </p>
        ) : null}
      </div>
      <aside>
        <h2 className="mb-2 text-sm font-semibold">Version history</h2>
        {versions.length ? (
          <ol className="relative max-h-[28rem] space-y-1.5 overflow-y-auto text-sm">
            {versions.map((v) => (
              <li key={v.n} className="border-border bg-surface rounded-lg border px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">v{v.n}</span>
                  <button
                    type="button"
                    className="text-primary text-xs hover:underline"
                    onClick={() => setText(v.content)}
                  >
                    Restore
                  </button>
                </div>
                <p className="text-fg-muted text-xs">
                  {new Date(v.at).toLocaleString("en-US", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}{" "}
                  · {v.words} words
                </p>
                {v.note ? <p className="text-xs">{v.note}</p> : null}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-fg-muted text-sm">No saved versions yet.</p>
        )}
      </aside>
    </div>
  );
}
