"use client";

import { useMemo, useState } from "react";
import { estimateCost } from "@/lib/costs";
import { Field, Input, Select } from "@/components/ui/form";

type SchoolCost = {
  id: string;
  name: string;
  academicYear: string | null;
  resident: number | null;
  residentFees: number | null;
  nonresident: number | null;
  nonresidentFees: number | null;
  living: number | null;
};

const money = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);

export function CostCalculator({ schools }: { schools: SchoolCost[] }) {
  const [tuition, setTuition] = useState("");
  const [fees, setFees] = useState("");
  const [living, setLiving] = useState("");
  const [other, setOther] = useState("");
  const [scholarship, setScholarship] = useState("");
  const [years, setYears] = useState("3");
  const [source, setSource] = useState<string | null>(null);

  function pick(id: string, residency: "resident" | "nonresident") {
    const s = schools.find((x) => x.id === id);
    if (!s) return;
    const t = residency === "resident" ? s.resident : (s.nonresident ?? s.resident);
    const f = residency === "resident" ? s.residentFees : (s.nonresidentFees ?? s.residentFees);
    setTuition(t !== null ? String(t) : "");
    setFees(f !== null ? String(f) : "");
    setLiving(s.living !== null ? String(s.living) : "");
    setSource(
      s.academicYear
        ? `${s.name} — ${s.academicYear} school-reported figures (${residency})`
        : `${s.name} — no verified figures available`,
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

  return (
    <div className="grid gap-6 lg:grid-cols-2">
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
        {source ? <p className="text-fg-muted text-xs">{source}</p> : null}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tuition / yr" htmlFor="c-t">
            <Input
              id="c-t"
              type="number"
              min={0}
              value={tuition}
              onChange={(e) => setTuition(e.target.value)}
            />
          </Field>
          <Field label="Mandatory fees / yr" htmlFor="c-f">
            <Input
              id="c-f"
              type="number"
              min={0}
              value={fees}
              onChange={(e) => setFees(e.target.value)}
            />
          </Field>
          <Field label="Living expenses / yr" htmlFor="c-l">
            <Input
              id="c-l"
              type="number"
              min={0}
              value={living}
              onChange={(e) => setLiving(e.target.value)}
            />
          </Field>
          <Field label="Other costs / yr" htmlFor="c-o" hint="Books, travel, insurance…">
            <Input
              id="c-o"
              type="number"
              min={0}
              value={other}
              onChange={(e) => setOther(e.target.value)}
            />
          </Field>
          <Field label="Scholarship offer / yr" htmlFor="c-s" hint="Only enter an actual offer.">
            <Input
              id="c-s"
              type="number"
              min={0}
              value={scholarship}
              onChange={(e) => setScholarship(e.target.value)}
            />
          </Field>
          <Field label="Years" htmlFor="c-y">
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
      <div className="border-border bg-surface-muted/50 rounded-xl border p-5" aria-live="polite">
        <h3 className="font-semibold">Your estimate</h3>
        {result && result.lines.length ? (
          <>
            <ul className="mt-3 space-y-1 text-sm">
              {result.lines.map((l) => (
                <li key={l.label} className="flex justify-between">
                  <span className="text-fg-muted">{l.label}</span>
                  <span className="num">{money(l.amount)}</span>
                </li>
              ))}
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
              <div className="flex justify-between font-semibold">
                <span>Net over {result.years} years</span>
                <span className="num">{money(result.totalNet)}</span>
              </div>
            </div>
            <p className="text-fg-muted mt-3 text-xs">
              Simple arithmetic: (tuition + fees + living + other − scholarship) × years. It ignores
              tuition increases, interest and taxes.
            </p>
          </>
        ) : (
          <p className="text-fg-muted mt-2 text-sm">Enter at least one cost to see an estimate.</p>
        )}
      </div>
    </div>
  );
}
