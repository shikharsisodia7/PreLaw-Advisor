"use client";

import { useMemo, useState } from "react";
import { estimateCost, tuitionFor, type TuitionRates } from "@/lib/costs";
import { Field, Input, Select } from "@/components/ui/form";
import { ProvenanceBadge, type Provenance } from "@/components/finance/provenance";

type SchoolCost = {
  id: string;
  name: string;
  academicYear: string | null;
  rates: TuitionRates;
  living: number | null;
};

const money = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);

/** The three cost lines that can hold a school's published figure: tuition, fees, living. */
type OriginKey = "t" | "f" | "l";

/** Where an estimate line's figure came from: the field it was filled into, or an assumption. */
function lineOrigin(
  label: string,
  origin: Record<OriginKey, Provenance | null>,
): Provenance | null {
  if (label === "Tuition") return origin.t;
  if (label === "Mandatory fees") return origin.f;
  if (label === "Living expenses") return origin.l;
  return "assumption";
}

export function CostCalculator({ schools }: Readonly<{ schools: SchoolCost[] }>) {
  const [tuition, setTuition] = useState("");
  const [fees, setFees] = useState("");
  const [living, setLiving] = useState("");
  const [other, setOther] = useState("");
  const [scholarship, setScholarship] = useState("");
  const [years, setYears] = useState("3");
  const [source, setSource] = useState<string | null>(null);
  // Which cost lines still hold the school's published figure (editing one makes it yours).
  const [origin, setOrigin] = useState<Record<OriginKey, Provenance | null>>({
    t: null,
    f: null,
    l: null,
  });
  const mark = (k: OriginKey, v: string) =>
    setOrigin((o) => ({ ...o, [k]: v.trim() === "" ? null : "assumption" }));

  function pick(id: string, residency: "resident" | "nonresident") {
    const s = schools.find((x) => x.id === id);
    if (!s) return;
    const { tuition: t, fees: f, basis } = tuitionFor(s.rates, residency);
    setTuition(t !== null ? String(t) : "");
    setFees(f !== null ? String(f) : "");
    setLiving(s.living !== null ? String(s.living) : "");
    setOrigin({
      t: t !== null ? "published" : null,
      f: f !== null ? "published" : null,
      l: s.living !== null ? "published" : null,
    });
    let tuitionKind = residency === "resident" ? "in-state" : "out-of-state";
    if (basis === "single_rate") tuitionKind = "one published rate for all students";
    if (basis === "not_reported") tuitionKind = `no ${tuitionKind} annual tuition reported`;
    setSource(
      s.academicYear
        ? `${s.name}, ${s.academicYear} figures reported in the ABA Standard 509 disclosure (${tuitionKind} tuition, off-campus living). Blank lines were not reported.`
        : `${s.name}: no verified published figures are on file, so nothing was filled in.`,
    );
  }

  const num = (s: string) => (s.trim() === "" ? null : Math.max(0, Number(s)));
  const result = useMemo(() => {
    try {
      return estimateCost({
        tuition: num(tuition),
        fees: num(fees),
        livingExpenses: num(living),
        otherCosts: num(other) ? [{ label: "Other costs you entered", amount: num(other)! }] : [],
        annualScholarship: num(scholarship),
        years: Math.min(6, Math.max(1, Math.round(Number(years) || 3))),
      });
    } catch {
      return null;
    }
  }, [tuition, fees, living, other, scholarship, years]);

  const label = (text: string, kind: Provenance | null) => (
    <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
      <span>{text}</span>
      {kind ? <ProvenanceBadge kind={kind} /> : null}
    </span>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
      <div className="space-y-3">
        {schools.length ? (
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Field label="Start from a school" htmlFor="calc-school">
              <Select
                id="calc-school"
                defaultValue=""
                onChange={(e) =>
                  e.target.value &&
                  pick(
                    e.target.value,
                    (document.getElementById("calc-res") as HTMLSelectElement).value as "resident",
                  )
                }
              >
                <option value="">Choose…</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Residency" htmlFor="calc-res">
              <Select
                id="calc-res"
                defaultValue="nonresident"
                onChange={(e) => {
                  const sel = (document.getElementById("calc-school") as HTMLSelectElement).value;
                  if (sel) pick(sel, e.target.value as "resident");
                }}
              >
                <option value="nonresident">Out-of-state</option>
                <option value="resident">In-state</option>
              </Select>
            </Field>
          </div>
        ) : null}
        {source ? (
          <p className="t-meta border-success/40 bg-success-soft/60 rounded-md border-l-4 px-3 py-2">
            {source}
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          <Field label={label("Tuition / yr", origin.t)} htmlFor="c-t">
            <Input
              id="c-t"
              type="number"
              min={0}
              value={tuition}
              onChange={(e) => {
                setTuition(e.target.value);
                mark("t", e.target.value);
              }}
            />
          </Field>
          <Field label={label("Mandatory fees / yr", origin.f)} htmlFor="c-f">
            <Input
              id="c-f"
              type="number"
              min={0}
              value={fees}
              onChange={(e) => {
                setFees(e.target.value);
                mark("f", e.target.value);
              }}
            />
          </Field>
          <Field label={label("Living expenses / yr", origin.l)} htmlFor="c-l">
            <Input
              id="c-l"
              type="number"
              min={0}
              value={living}
              onChange={(e) => {
                setLiving(e.target.value);
                mark("l", e.target.value);
              }}
            />
          </Field>
          <Field
            label={label("Other costs / yr", other.trim() ? "assumption" : null)}
            htmlFor="c-o"
            hint="Books, travel, insurance…"
          >
            <Input
              id="c-o"
              type="number"
              min={0}
              value={other}
              onChange={(e) => setOther(e.target.value)}
            />
          </Field>
          <Field
            label={label("Scholarship offer / yr", scholarship.trim() ? "assumption" : null)}
            htmlFor="c-s"
            hint="Only enter an actual offer."
          >
            <Input
              id="c-s"
              type="number"
              min={0}
              value={scholarship}
              onChange={(e) => setScholarship(e.target.value)}
            />
          </Field>
          <Field label={label("Years", "assumption")} htmlFor="c-y">
            <Input
              id="c-y"
              type="number"
              min={1}
              max={6}
              value={years}
              onChange={(e) => setYears(e.target.value)}
            />
          </Field>
        </div>
      </div>
      <div
        className="border-border bg-surface-muted self-start rounded-lg border p-5"
        aria-live="polite"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Your estimate</h3>
          <ProvenanceBadge kind="estimate" />
        </div>
        {result?.lines.length ? (
          <>
            <ul className="mt-3 space-y-1 text-sm">
              {result.lines.map((l) => {
                const k = lineOrigin(l.label, origin);
                return (
                  <li key={l.label} className="flex justify-between gap-3">
                    <span className="text-fg-muted">
                      {l.label}
                      <span className="text-xs">
                        {" "}
                        · {k === "published" ? "published" : "your figure"}
                      </span>
                    </span>
                    <span className="num">{money(l.amount)}</span>
                  </li>
                );
              })}
              {result.annualScholarship ? (
                <li className="text-success flex justify-between">
                  <span>Scholarship</span>
                  <span className="num">−{money(result.annualScholarship)}</span>
                </li>
              ) : null}
            </ul>
            <div className="border-border mt-3 space-y-1 border-t pt-3 text-sm">
              <div className="flex justify-between font-semibold">
                <span>Net per year</span>
                <span className="num">{money(result.annualNet)}</span>
              </div>
              <div className="flex items-baseline justify-between font-semibold">
                <span>Net over {result.years} years</span>
                <span className="num text-xl">{money(result.totalNet)}</span>
              </div>
            </div>
            <p className="text-fg-muted mt-3 text-xs">
              Simple arithmetic: (tuition + fees + living + other − scholarship) × years. It ignores
              tuition increases, interest and taxes, so it is an estimate, not a guaranteed cost.
            </p>
          </>
        ) : (
          <p className="text-fg-muted mt-2 text-sm">
            Enter at least one cost, or start from a school, to see an estimate.
          </p>
        )}
      </div>
    </div>
  );
}
