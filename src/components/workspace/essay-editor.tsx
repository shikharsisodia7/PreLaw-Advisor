"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { saveEssayVersion } from "@/server/actions/workspace";
import { Button } from "@/components/ui/button";
import { FormMessage, Input } from "@/components/ui/form";
import { ProgressBar } from "@/components/ui/panel";
import { DEFAULT_TIME_ZONE } from "@/lib/deadlines";
import { cn } from "@/lib/cn";

type Version = { n: number; at: string; words: number; note: string | null; content: string };

function saveStateText(dirty: boolean, versions: Version[]): string {
  if (dirty) return "Unsaved changes";
  return versions.length ? `Version ${versions[0]!.n}` : "Not saved yet";
}

function saveButtonLabel(pending: boolean, dirty: boolean): string {
  if (pending) return "Saving…";
  return dirty ? "Save version" : "No changes";
}

function versionCountText(count: number): string {
  if (!count) return "Each save is kept here.";
  const noun = count === 1 ? "version" : "versions";
  return `${count} saved ${noun}. Restoring loads the text into the editor; save to keep it.`;
}

/** Offers an unsaved draft kept in this browser; it is never applied without a click. */
function DraftOffer({
  onRestore,
  onDismiss,
}: Readonly<{ onRestore: () => void; onDismiss: () => void }>) {
  return (
    <output className="border-info/25 bg-info-soft text-info flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
      <span>You have unsaved changes from a previous visit in this browser.</span>
      <span className="flex gap-3">
        <button type="button" className="font-semibold underline" onClick={onRestore}>
          Restore draft
        </button>
        <button type="button" className="underline" onClick={onDismiss}>
          Dismiss
        </button>
      </span>
    </output>
  );
}

/** Word, character and page counts against the school's limits. */
function EditorCounts({
  words,
  chars,
  wordLimit,
  characterLimit,
  pageLimit,
}: Readonly<{
  words: number;
  chars: number;
  wordLimit: number | null;
  characterLimit: number | null;
  pageLimit: number | null;
}>) {
  const overWords = wordLimit !== null && words > wordLimit;
  const overChars = characterLimit !== null && chars > characterLimit;
  const pct = wordLimit ? Math.min(100, (words / wordLimit) * 100) : null;
  return (
    <div
      className="border-border flex flex-wrap items-center gap-x-6 gap-y-2 border-t px-4 py-2.5 text-sm"
      aria-live="polite"
    >
      <span className={cn("num font-semibold", overWords && "text-danger")}>
        {words.toLocaleString()} words
        {wordLimit ? (
          <span className={cn("font-normal", !overWords && "text-fg-muted")}>
            {" "}
            of {wordLimit.toLocaleString()} limit
          </span>
        ) : null}
        {overWords ? <span className="font-normal"> (over the limit)</span> : null}
      </span>
      <span className={cn("num", overChars ? "text-danger font-semibold" : "text-fg-muted")}>
        {chars.toLocaleString()} characters
        {characterLimit ? ` of ${characterLimit.toLocaleString()}` : ""}
      </span>
      {pageLimit ? (
        <span className="text-fg-muted">
          {pageLimit}-page limit (check formatting in your final document)
        </span>
      ) : null}
      {pct !== null ? (
        <ProgressBar
          value={pct}
          label="Words used of the limit"
          className="ml-auto w-32"
          tone={overWords ? "primary" : "success"}
        />
      ) : null}
    </div>
  );
}

function VersionHistory({
  versions,
  onRestore,
}: Readonly<{ versions: Version[]; onRestore: (content: string) => void }>) {
  return (
    <aside aria-labelledby="versions-h" className="border-border rounded-lg border">
      <div className="border-border border-b px-4 py-3">
        <h2 id="versions-h" className="font-bold">
          Version history
        </h2>
        <p className="t-meta mt-0.5">{versionCountText(versions.length)}</p>
      </div>
      {versions.length ? (
        <ol className="divide-border max-h-[32rem] divide-y overflow-y-auto text-sm">
          {versions.map((v, i) => (
            <li key={v.n} className="px-4 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">
                  Version {v.n}
                  {i === 0 ? <span className="text-fg-muted font-normal"> · latest</span> : null}
                </span>
                <button
                  type="button"
                  className="text-primary text-xs font-semibold hover:underline"
                  onClick={() => onRestore(v.content)}
                >
                  Restore<span className="sr-only"> version {v.n}</span>
                </button>
              </div>
              <p className="t-meta">
                {new Date(v.at).toLocaleString("en-US", {
                  dateStyle: "medium",
                  timeStyle: "short",
                  timeZone: DEFAULT_TIME_ZONE,
                })}{" "}
                · <span className="num">{v.words.toLocaleString()}</span> words
              </p>
              {v.note ? <p className="mt-0.5 text-xs">{v.note}</p> : null}
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-fg-muted px-4 py-3 text-sm">No saved versions yet.</p>
      )}
    </aside>
  );
}

export function EssayEditor({
  essayId,
  initial,
  wordLimit,
  characterLimit,
  pageLimit,
  versions,
}: Readonly<{
  essayId: string;
  initial: string;
  wordLimit: number | null;
  characterLimit: number | null;
  pageLimit: number | null;
  versions: Version[];
}>) {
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
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="min-w-0 space-y-3">
        {offerDraft ? (
          <DraftOffer
            onRestore={() => {
              setText(storedDraft!);
              setDraftDismissed(true);
            }}
            onDismiss={() => setDraftDismissed(true)}
          />
        ) : null}
        <div className="border-border-strong focus-within:border-primary focus-within:ring-primary/25 bg-surface overflow-hidden rounded-lg border focus-within:ring-2">
          <div className="border-border bg-surface-muted flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b px-4 py-2 text-sm">
            <label htmlFor="essay-text" className="font-semibold">
              Essay text
            </label>
            <span className="text-fg-muted">{saveStateText(dirty, versions)}</span>
          </div>
          <textarea
            id="essay-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="bg-surface text-fg block min-h-[28rem] w-full resize-y border-0 px-5 py-4 text-[1.0625rem] leading-[1.75] focus:outline-none"
            placeholder="Write or paste your draft…"
            maxLength={200000}
          />
          <EditorCounts
            words={words}
            chars={chars}
            wordLimit={wordLimit}
            characterLimit={characterLimit}
            pageLimit={pageLimit}
          />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-48 flex-1">
            <label htmlFor="version-note" className="mb-1.5 block text-sm font-semibold">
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
            {saveButtonLabel(pending, dirty)}
          </Button>
        </div>
        {msg ? <FormMessage tone={msg.tone}>{msg.text}</FormMessage> : null}
        {dirty ? (
          <p className="t-meta">
            Unsaved changes are kept in this browser until you save a version.
          </p>
        ) : null}
      </div>
      <VersionHistory versions={versions} onRestore={setText} />
    </div>
  );
}
