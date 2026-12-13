"use client";

import { CITATION } from "@/lib/advisor/guard";
import { Fragment, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { askAdvisor, type AdvisorAnswer } from "@/server/actions/advisor";
import { Button } from "@/components/ui/button";
import { Checkbox, FormMessage, Textarea } from "@/components/ui/form";
import { RECORD_KIND_LABELS, type RecordKind } from "@/lib/advisor/records";
import { ProvenanceBadge, type Provenance } from "@/components/finance/provenance";
import { cn } from "@/lib/cn";

/** Record kinds use the same labeled badges as the rest of the portal. */
const KIND_PROVENANCE: Record<RecordKind, Provenance> = {
  published: "published",
  your_data: "assumption",
  calculated: "estimate",
};
const KIND_ORDER: RecordKind[] = ["published", "your_data", "calculated"];

const SHARE_LABELS = {
  includeScores: "highest official LSAT and GPA",
  includeLsat: "LSAT history (official and practice, kept apart)",
  includeOpportunities: "saved opportunities",
  includeDeadlines: "deadlines in the next 30 days",
} as const;
type ShareKey = keyof typeof SHARE_LABELS;

type Turn = {
  id: number;
  question: string;
  schools: string[];
  shared: ShareKey[];
  answer: AdvisorAnswer;
};

/**
 * Turn "[R1]" and "[R1, R3]" in a model answer into links to the cited records, each tagged with
 * the record's kind so a reader can see whether a statement rests on published data, their own
 * data or a calculation. Unknown ids are left as written.
 */
function withCitations(
  text: string,
  records: AdvisorAnswer["records"],
  anchor: (id: string) => string,
) {
  const byId = new Map(records.map((r) => [r.id, r]));
  const out: ReactNode[] = [];
  const re = new RegExp(CITATION.source, "g");
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const ids = m[1]!.split(/,[ \t]*/);
    out.push(
      <span key={`c${k++}`} className="whitespace-nowrap">
        {ids.map((id, i) => {
          const r = byId.get(id);
          if (!r) return <Fragment key={id}>{`[${id}]`}</Fragment>;
          return (
            <a
              key={id}
              href={`#${anchor(id)}`}
              className={cn(
                "num mx-0.5 inline-flex items-center rounded-sm border px-1 align-baseline text-[0.6875rem] leading-4 font-bold no-underline hover:underline",
                r.kind === "published" && "border-success/40 bg-success-soft text-success",
                r.kind === "your_data" && "border-primary/30 bg-primary-soft text-primary-strong",
                r.kind === "calculated" && "border-info/30 bg-info-soft text-info",
              )}
            >
              {id}
              <span className="sr-only">
                {i === 0 ? ", source: " : ", "}
                {RECORD_KIND_LABELS[r.kind].toLowerCase()}
              </span>
            </a>
          );
        })}
      </span>,
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function AnswerBlock({ turn }: Readonly<{ turn: Turn }>) {
  const a = turn.answer;
  const anchor = (id: string) => `turn-${turn.id}-${id}`;
  const counts = KIND_ORDER.map((k) => ({ k, n: a.records.filter((r) => r.kind === k).length }));
  const yours = a.records.filter((r) => r.kind === "your_data").map((r) => r.label);
  return (
    <article className="space-y-3" aria-label={`Answer to: ${turn.question}`}>
      <div className="flex justify-end">
        <div className="bg-band max-w-[85%] rounded-lg rounded-br-sm px-4 py-2.5 text-[0.9375rem]">
          <p className="t-eyebrow text-fg-muted text-[0.625rem]">You asked</p>
          <p className="mt-0.5 whitespace-pre-line">{turn.question}</p>
          <p className="t-meta mt-1">
            {turn.shared.length
              ? `You chose to share: ${turn.shared.map((k) => SHARE_LABELS[k]).join("; ")}.`
              : "You did not tick any of your records to share."}
            {yours.length ? ` Your data in this answer: ${yours.join("; ")}.` : ""}
          </p>
        </div>
      </div>

      <section
        className={cn(
          "bg-surface border-border rounded-lg border border-l-4 px-4 py-4 sm:px-5",
          a.generated ? "border-l-warning" : "border-l-border-strong",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[1.0625rem] font-bold">
            {a.generated ? "Generated explanation" : "Answer"}
          </h2>
          {a.generated ? (
            <ProvenanceBadge kind="model">Model-generated from the records below</ProvenanceBadge>
          ) : (
            <span className="t-meta">No AI used</span>
          )}
        </div>
        <p className="mt-2 text-[0.9375rem] leading-relaxed whitespace-pre-line">
          {a.generated ? withCitations(a.answer, a.records, anchor) : a.answer}
        </p>
        {a.generated ? (
          <p className="t-meta mt-3">
            Written by {a.model ?? "an AI model"} from the numbered records only. Each bracketed
            number links to its record; check important facts there and on the school&rsquo;s own
            site. It is not a prediction of admission and not legal advice.
          </p>
        ) : null}
      </section>

      {a.records.length ? (
        <section className="border-border rounded-lg border">
          <div className="border-border flex flex-wrap items-baseline justify-between gap-2 border-b px-4 py-3 sm:px-5">
            <h3 className="font-bold">Records used</h3>
            <p className="t-meta">
              {counts
                .filter((c) => c.n)
                .map((c) => `${c.n} ${RECORD_KIND_LABELS[c.k].toLowerCase()}`)
                .join(" · ")}
            </p>
          </div>
          <ol className="divide-border divide-y">
            {a.records.map((r) => (
              <li key={r.id} id={anchor(r.id)} className="scroll-mt-44 px-4 py-3 sm:px-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="num bg-band rounded-sm px-1.5 text-xs font-bold">{r.id}</span>
                  <span className="font-semibold">{r.label}</span>
                  <ProvenanceBadge kind={KIND_PROVENANCE[r.kind]}>
                    {RECORD_KIND_LABELS[r.kind]}
                  </ProvenanceBadge>
                </div>
                <p className="text-fg-muted mt-1 text-sm">{r.text}</p>
                {r.source && /^https?:\/\//.test(r.source.url) ? (
                  <a
                    href={r.source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary mt-1 inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                  >
                    {r.source.title} <ExternalLink className="h-3 w-3" aria-hidden />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </article>
  );
}

/** Add or remove a school from the selection; at most four can be selected. */
function toggleSchool(cur: string[], slug: string): string[] {
  if (cur.includes(slug)) return cur.filter((s) => s !== slug);
  return cur.length >= 4 ? cur : [...cur, slug];
}

export function AdvisorChat({ schools }: Readonly<{ schools: { slug: string; name: string }[] }>) {
  const [selected, setSelected] = useState<string[]>(schools.slice(0, 2).map((s) => s.slug));
  const [question, setQuestion] = useState("");
  const [share, setShare] = useState<Record<ShareKey, boolean>>({
    includeScores: false,
    includeLsat: false,
    includeOpportunities: false,
    includeDeadlines: false,
  });
  const [turns, setTurns] = useState<Turn[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const nextId = useRef(1);
  const hintId = useId();

  const toggle = (slug: string) => setSelected((cur) => toggleSchool(cur, slug));
  const sharedNow = (Object.keys(SHARE_LABELS) as ShareKey[]).filter((k) => share[k]);
  const recordWord = sharedNow.length === 1 ? "record" : "records";
  const sharingText = sharedNow.length
    ? `sharing ${sharedNow.length} of your ${recordWord}`
    : "none of your records shared";

  return (
    <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside
        aria-label="What the advisor may use"
        className="space-y-4 lg:sticky lg:top-44 lg:self-start"
      >
        <div className="border-border rounded-lg border">
          <h2 className="border-border border-b px-4 py-3 text-sm font-bold">
            Schools to consider <span className="text-fg-muted font-normal">(max 4)</span>
          </h2>
          <div className="px-4 py-3">
            {schools.length ? (
              <ul className="space-y-1.5">
                {schools.map((s) => (
                  <li key={s.slug}>
                    <Checkbox
                      label={s.name}
                      checked={selected.includes(s.slug)}
                      onChange={() => toggle(s.slug)}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-fg-muted text-sm">
                Save schools first; the advisor answers about schools on your list.
              </p>
            )}
          </div>
        </div>
        <fieldset className="border-border rounded-lg border">
          <legend className="sr-only">Share with the advisor for this question</legend>
          <p aria-hidden className="border-border border-b px-4 py-3 text-sm font-bold">
            Share with the advisor for this question
          </p>
          <div className="space-y-1.5 px-4 py-3">
            <p className="text-fg-muted mb-2 text-xs">
              Nothing of yours is included unless you tick it here.
            </p>
            <Checkbox
              label="My highest official LSAT and GPA"
              checked={share.includeScores}
              onChange={(e) => setShare((s) => ({ ...s, includeScores: e.target.checked }))}
            />
            <Checkbox
              label="My LSAT history (official and practice, kept apart)"
              checked={share.includeLsat}
              onChange={(e) => setShare((s) => ({ ...s, includeLsat: e.target.checked }))}
            />
            <Checkbox
              label="My saved opportunities"
              checked={share.includeOpportunities}
              onChange={(e) => setShare((s) => ({ ...s, includeOpportunities: e.target.checked }))}
            />
            <Checkbox
              label="My deadlines in the next 30 days"
              checked={share.includeDeadlines}
              onChange={(e) => setShare((s) => ({ ...s, includeDeadlines: e.target.checked }))}
            />
          </div>
        </fieldset>
        <div className="border-border bg-surface-muted rounded-lg border px-4 py-3 text-sm">
          <p className="font-semibold">How answers are labeled</p>
          <ul className="mt-2 space-y-1.5">
            <li>
              <ProvenanceBadge kind="published">Published data</ProvenanceBadge>{" "}
              <span className="t-meta">official, with a source</span>
            </li>
            <li>
              <ProvenanceBadge kind="assumption">Your data</ProvenanceBadge>{" "}
              <span className="t-meta">what you entered</span>
            </li>
            <li>
              <ProvenanceBadge kind="estimate">Calculated</ProvenanceBadge>{" "}
              <span className="t-meta">arithmetic, not a prediction</span>
            </li>
            <li>
              <ProvenanceBadge kind="model" />{" "}
              <span className="t-meta">the AI&rsquo;s wording</span>
            </li>
          </ul>
        </div>
      </aside>

      <div className="min-w-0 space-y-6">
        {turns.length ? (
          <div className="space-y-8" aria-live="polite">
            {turns.map((t) => (
              <AnswerBlock key={t.id} turn={t} />
            ))}
          </div>
        ) : (
          <div className="border-border-strong/60 bg-surface-muted rounded-lg border border-dashed px-5 py-6">
            <p className="font-semibold">Ask about the schools on your list</p>
            <ul className="text-fg-muted mt-2 list-disc space-y-1 pl-5 text-[0.9375rem]">
              <li>How do these schools&rsquo; bar passage and tuition compare?</li>
              <li>What was the median LSAT for the latest entering class?</li>
              <li>What is still open on my checklist?</li>
            </ul>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            const q = question;
            const schoolsNow = selected;
            const sharedKeys = sharedNow;
            start(async () => {
              const res = await askAdvisor({
                question: q,
                schools: schoolsNow,
                ...share,
              });
              if (res.ok) {
                setTurns((cur) => [
                  ...cur,
                  {
                    id: nextId.current++,
                    question: q,
                    schools: schoolsNow,
                    shared: sharedKeys,
                    answer: res.data,
                  },
                ]);
                setQuestion("");
              } else setError(res.error);
            });
          }}
          className="border-border bg-surface-muted space-y-2 rounded-lg border p-4"
        >
          <label htmlFor="q" className="text-sm font-semibold">
            Your question
          </label>
          <Textarea
            id="q"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={1000}
            aria-describedby={hintId}
            placeholder="How do these schools' bar passage and tuition compare? What's still open on my checklist?"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p id={hintId} className="t-meta">
              {selected.length} school{selected.length === 1 ? "" : "s"} selected · {sharingText}
            </p>
            <Button type="submit" disabled={pending || question.trim().length < 3}>
              {pending ? "Thinking…" : "Ask"}
            </Button>
          </div>
        </form>
        {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      </div>
    </div>
  );
}
