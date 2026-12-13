/**
 * Fees LSAC publishes, each with the page it was read from and the date it was read. Nothing here
 * is filled in from memory: when LSAC changes a fee, read the page again and update the amount,
 * the URL and `readOn` together. Only these public fee figures are read from LSAC; nothing else
 * on its site is fetched (robots.txt was checked before reading).
 */
export type PublishedFee = {
  label: string;
  /** U.S. dollars, as printed. */
  amount: number;
  /** What the fee covers or how it is charged, in LSAC's terms. */
  note: string;
  sourceUrl: string;
  sourceTitle: string;
  /** Date-only (YYYY-MM-DD) day the figure was read from `sourceUrl`. */
  readOn: string;
};

const CAS_PAGE =
  "https://www.lsac.org/applying-law-school/jd-application-process/credential-assembly-service-cas";
const FEES_PAGE = "https://www.lsac.org/lsat/register-lsat/lsat-cas-fees";

export const LSAC_FEES = {
  /** Read from "LSAT & CAS Fees" on 2026-12-12: "LSAT (includes LSAT Argumentative Writing) $253". */
  lsat: {
    label: "LSAT registration",
    amount: 253,
    note: "Includes LSAT Argumentative Writing. LSAC lists this fee for the August 2026–June 2027 testing year; it is the same for first-time and repeat test takers.",
    sourceUrl: FEES_PAGE,
    sourceTitle: "LSAT & CAS Fees",
    readOn: "2026-12-12",
  },
  cas: {
    label: "Credential Assembly Service (CAS)",
    amount: 219,
    note: "One subscription, active for five years.",
    sourceUrl: CAS_PAGE,
    sourceTitle: "Credential Assembly Service (CAS)",
    readOn: "2026-12-05",
  },
  report: {
    label: "Law School Report",
    amount: 45,
    note: "One report for each law school you apply to.",
    sourceUrl: CAS_PAGE,
    sourceTitle: "Credential Assembly Service (CAS)",
    readOn: "2026-12-05",
  },
} as const satisfies Record<string, PublishedFee>;
