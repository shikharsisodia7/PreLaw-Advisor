"use client";

import { buttonClass } from "@/components/ui/button";

/** Opens the browser's print dialog, where the student can also save the page as a PDF. */
export function PrintButton() {
  return (
    <button type="button" className={buttonClass("primary")} onClick={() => window.print()}>
      Print or save as PDF
    </button>
  );
}
