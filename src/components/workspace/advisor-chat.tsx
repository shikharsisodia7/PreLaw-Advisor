"use client";

import { useState, useTransition } from "react";
import { ExternalLink } from "lucide-react";
import { askAdvisor, type AdvisorAnswer } from "@/server/actions/advisor";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox, FormMessage, Textarea } from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";
import { RECORD_KIND_LABELS } from "@/lib/advisor/records";

const KIND_TONE = { your_data: "primary", published: "success", calculated: "info" } as const;

export function AdvisorChat({ schools }: { schools: { slug: string; name: string }[] }) {
  const [selected, setSelected] = useState<string[]>(schools.slice(0, 2).map((s) => s.slug));
  const [question, setQuestion] = useState("");
  const [includeScores, setIncludeScores] = useState(false);
  const [includeLsat, setIncludeLsat] = useState(false);
  const [includeOpportunities, setIncludeOpportunities] = useState(false);
  const [includeDeadlines, setIncludeDeadlines] = useState(false);
  const [answer, setAnswer] = useState<AdvisorAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const toggle = (slug: string) =>
    setSelected((cur) =>
      cur.includes(slug) ? cur.filter((s) => s !== slug) : cur.length >= 4 ? cur : [...cur, slug],
    );

  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
      <Card>
        <h2 className="text-sm font-semibold">Schools to consider (max 4)</h2>
        {schools.length ? (
          <ul className="mt-2 space-y-1.5">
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
          <p className="text-fg-muted mt-2 text-sm">
            Save schools first — the advisor answers about schools on your list.
          </p>
        )}
        <fieldset className="border-border mt-4 space-y-1.5 border-t pt-3">
          <legend className="text-sm font-semibold">
            Share with the advisor for this question
          </legend>
          <p className="text-fg-muted text-xs">
            Nothing of yours is included unless you tick it here.
          </p>
          <Checkbox
            label="My highest official LSAT and GPA"
            checked={includeScores}
            onChange={(e) => setIncludeScores(e.target.checked)}
          />
          <Checkbox
            label="My LSAT history (official and practice, kept apart)"
            checked={includeLsat}
            onChange={(e) => setIncludeLsat(e.target.checked)}
          />
          <Checkbox
            label="My saved opportunities"
            checked={includeOpportunities}
            onChange={(e) => setIncludeOpportunities(e.target.checked)}
          />
          <Checkbox
            label="My deadlines in the next 30 days"
            checked={includeDeadlines}
            onChange={(e) => setIncludeDeadlines(e.target.checked)}
          />
        </fieldset>
      </Card>
      <div className="space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            start(async () => {
              const res = await askAdvisor({
                question,
                schools: selected,
                includeScores,
                includeLsat,
                includeOpportunities,
                includeDeadlines,
              });
              if (res.ok) setAnswer(res.data);
              else setError(res.error);
            });
          }}
          className="space-y-2"
        >
          <label htmlFor="q" className="text-sm font-medium">
            Your question
          </label>
          <Textarea
            id="q"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={1000}
            placeholder="How do these schools' bar passage and tuition compare? What's still open on my checklist?"
          />
          <Button type="submit" disabled={pending || question.trim().length < 3}>
            {pending ? "Thinking…" : "Ask"}
          </Button>
        </form>
        {error ? <FormMessage tone="error">{error}</FormMessage> : null}
        {answer ? (
          <div className="space-y-4" aria-live="polite">
            <Card>
              <div className="mb-2 flex items-center gap-2">
                <h2 className="text-sm font-semibold">
                  {answer.generated ? "Generated explanation" : "Answer"}
                </h2>
                {answer.generated ? (
                  <Badge tone="info">Model-generated from the records below</Badge>
                ) : (
                  <Badge>No AI used</Badge>
                )}
              </div>
              <p className="text-sm leading-relaxed whitespace-pre-line">{answer.answer}</p>
            </Card>
            <Card>
              <h2 className="mb-2 text-sm font-semibold">Records used</h2>
              <ul className="space-y-2 text-sm">
                {answer.records.map((r) => (
                  <li key={r.id} className="border-border rounded-lg border px-3 py-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs">[{r.id}]</span>
                      <span className="font-medium">{r.label}</span>
                      <Badge tone={KIND_TONE[r.kind]}>{RECORD_KIND_LABELS[r.kind]}</Badge>
                    </div>
                    <p className="text-fg-muted mt-1">{r.text}</p>
                    {r.source && /^https?:\/\//.test(r.source.url) ? (
                      <a
                        href={r.source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary mt-1 inline-flex items-center gap-1 text-xs hover:underline"
                      >
                        {r.source.title} <ExternalLink className="h-3 w-3" aria-hidden />
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        ) : null}
      </div>
    </div>
  );
}
