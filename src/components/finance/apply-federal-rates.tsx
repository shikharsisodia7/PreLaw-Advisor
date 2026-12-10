"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui/button";

/**
 * One-click suggestion: fills the loan rate and fee inputs with the verified 2026–27 Direct
 * Unsubsidized graduate figures. Nothing is filled until the student clicks.
 */
export function ApplyFederalRates({
  rateInputId,
  feeInputId,
  rate,
  fee,
}: Readonly<{
  rateInputId: string;
  feeInputId: string;
  rate: number;
  fee: number;
}>) {
  const [msg, setMsg] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        className={buttonClass("secondary", "sm")}
        onClick={() => {
          const r = document.getElementById(rateInputId) as HTMLInputElement | null;
          const f = document.getElementById(feeInputId) as HTMLInputElement | null;
          if (r) r.value = String(rate);
          if (f) f.value = String(fee);
          setMsg(`Filled ${rate}% interest and ${fee}% fee. Save the scenario to keep them.`);
        }}
      >
        Use {rate}% rate and {fee}% fee
      </button>
      <span role="status" aria-live="polite" className="t-meta">
        {msg}
      </span>
    </div>
  );
}
