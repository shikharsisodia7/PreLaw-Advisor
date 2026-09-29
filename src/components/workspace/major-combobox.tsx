"use client";

import { useEffect, useId, useRef, useState } from "react";

type Major = { code: string; title: string; level: number; series: string };

/**
 * Searchable field-of-study input (ARIA 1.2 combobox with a listbox popup).
 *
 * The visible text is always submitted, so a major that is not in the taxonomy is kept in the
 * applicant's own words. Choosing a suggestion also submits its CIP code. Results come from
 * the server a few at a time; the taxonomy is never downloaded whole. Without JavaScript this
 * is an ordinary text field.
 */
export function MajorCombobox({
  name,
  label,
  defaultText = "",
  defaultCode = "",
  hint,
}: {
  /** Field prefix: submits `${name}Text` and `${name}Code`. */
  name: string;
  label: string;
  defaultText?: string;
  defaultCode?: string;
  hint?: string;
}) {
  const id = useId();
  const [text, setText] = useState(defaultText);
  const [code, setCode] = useState(defaultCode);
  const [results, setResults] = useState<Major[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [status, setStatus] = useState("");
  const typed = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!typed.current) return;
    const q = text.trim();
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/majors?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (!res.ok) return;
        const data = (await res.json()) as { results: Major[] };
        setResults(data.results);
        setActive(-1);
        setOpen(true);
        setStatus(
          data.results.length
            ? `${data.results.length} suggestions. Use the arrow keys to choose one.`
            : "No matching field. Your own wording will be saved.",
        );
      } catch {
        // Aborted or offline: the typed text is still submitted.
      }
    }, 180);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [text]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const choose = (m: Major) => {
    typed.current = false;
    setText(m.title);
    setCode(m.code);
    setOpen(false);
    setStatus(`${m.title} selected.`);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open && results.length) setOpen(true);
      setActive((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(-1, i - 1));
    } else if (e.key === "Enter" && open && active >= 0 && results[active]) {
      e.preventDefault();
      choose(results[active]);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
    }
  };

  const listId = `${id}-list`;
  const showList = open && text.trim().length >= 2;
  return (
    <div ref={box} className="relative space-y-1.5">
      <label htmlFor={id} className="text-fg block text-sm font-medium">
        {label}
      </label>
      <input type="hidden" name={`${name}Code`} value={code} />
      <input
        id={id}
        name={`${name}Text`}
        type="text"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${id}-opt-${active}` : undefined}
        aria-describedby={`${id}-hint`}
        autoComplete="off"
        maxLength={200}
        value={text}
        onChange={(e) => {
          typed.current = true;
          setText(e.target.value);
          // Editing the text detaches it from the previously chosen code.
          setCode("");
          if (e.target.value.trim().length < 2) {
            setOpen(false);
            setResults([]);
          }
        }}
        onFocus={() => results.length > 0 && setOpen(true)}
        onKeyDown={onKeyDown}
        className="border-border-strong bg-surface text-fg placeholder:text-fg-muted/80 focus:border-slate focus:ring-slate/30 block h-10 w-full rounded-sm border px-3 py-2 text-sm focus:ring-2 focus:outline-none"
        placeholder="Start typing, e.g. political science"
      />
      <ul
        id={listId}
        role="listbox"
        aria-label={`${label} suggestions`}
        hidden={!showList}
        className="border-rule bg-bg shadow-card absolute top-full right-0 left-0 z-30 mt-1 max-h-72 overflow-y-auto border-t-2"
      >
        {results.map((m, i) => (
          <li
            key={m.code}
            id={`${id}-opt-${i}`}
            role="option"
            aria-selected={i === active}
            onMouseDown={(e) => {
              e.preventDefault();
              choose(m);
            }}
            onMouseEnter={() => setActive(i)}
            className="border-border aria-selected:bg-band-warm cursor-pointer border-b px-3 py-2"
          >
            <span className="block text-sm">{m.title}</span>
            <span className="t-meta block text-xs">
              {m.series} · CIP {m.code}
            </span>
          </li>
        ))}
        {results.length === 0 ? (
          <li role="option" aria-selected={false} aria-disabled className="t-meta px-3 py-2">
            No matching field. Your own wording will be saved.
          </li>
        ) : null}
      </ul>
      <p id={`${id}-hint`} className="text-fg-muted text-xs">
        {code ? `Matched to CIP ${code}. ` : ""}
        {hint ?? "Choose a suggestion, or keep your own wording if your field is not listed."}
      </p>
      <p role="status" aria-live="polite" className="sr-only">
        {status}
      </p>
    </div>
  );
}
