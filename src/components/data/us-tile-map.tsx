import Link from "next/link";
import type { ReactNode } from "react";
import { stateName } from "@/lib/geo";

/**
 * A tile map of the United States: each state is one equal square, placed near its real
 * position, shaded by how many law schools it has. Equal tiles keep small states as readable as
 * large ones. Each tile links to the directory filtered to that state.
 */
const LAYOUT: Record<string, [number, number]> = {
  AK: [0, 0],
  ME: [10, 0],
  VT: [9, 1],
  NH: [10, 1],
  WA: [0, 2],
  ID: [1, 2],
  MT: [2, 2],
  ND: [3, 2],
  MN: [4, 2],
  IL: [5, 2],
  WI: [6, 2],
  MI: [7, 2],
  NY: [9, 2],
  MA: [10, 2],
  OR: [0, 3],
  NV: [1, 3],
  WY: [2, 3],
  SD: [3, 3],
  IA: [4, 3],
  IN: [5, 3],
  OH: [6, 3],
  PA: [7, 3],
  NJ: [8, 3],
  CT: [9, 3],
  RI: [10, 3],
  CA: [0, 4],
  UT: [1, 4],
  CO: [2, 4],
  NE: [3, 4],
  MO: [4, 4],
  KY: [5, 4],
  WV: [6, 4],
  VA: [7, 4],
  MD: [8, 4],
  DE: [9, 4],
  AZ: [1, 5],
  NM: [2, 5],
  KS: [3, 5],
  AR: [4, 5],
  TN: [5, 5],
  NC: [6, 5],
  SC: [7, 5],
  DC: [8, 5],
  OK: [3, 6],
  LA: [4, 6],
  MS: [5, 6],
  AL: [6, 6],
  GA: [7, 6],
  HI: [0, 7],
  TX: [3, 7],
  FL: [7, 7],
  PR: [9, 7],
};

const COLS = 11;
const ROWS = 8;

function shadeLevel(n: number, max: number): number {
  if (n === 0) return 0;
  const share = n / max;
  if (share > 0.66) return 5;
  if (share > 0.4) return 4;
  if (share > 0.2) return 3;
  if (share > 0.08) return 2;
  return 1;
}

/** Six shades from none to many; the text color travels with each shade in both themes. */
function shade(n: number, max: number): { bg: string; fg: string } {
  const level = shadeLevel(n, max);
  return { bg: `var(--tile-${level})`, fg: `var(--tile-${level}-fg)` };
}

export function UsTileMap({
  counts,
  hrefFor = (code) => `/schools?state=${code}`,
  caption = "Number of ABA-listed law schools in each state or territory. Select a state to see them.",
}: Readonly<{
  counts: { state: string; schools: number }[];
  /** Where a state's tile links to (defaults to the directory filtered to that state). */
  hrefFor?: (code: string) => string;
  caption?: ReactNode;
}>) {
  const byState = new Map(counts.map((c) => [c.state, c.schools]));
  const max = Math.max(1, ...counts.map((c) => c.schools));
  return (
    <figure>
      <div
        className="grid gap-1"
        style={{
          gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${ROWS}, auto)`,
        }}
      >
        {Object.entries(LAYOUT).map(([code, [col, row]]) => {
          const n = byState.get(code) ?? 0;
          const c = shade(n, max);
          const label = `${stateName(code) ?? code}: ${n} ${n === 1 ? "school" : "schools"}`;
          const style = { gridColumn: col + 1, gridRow: row + 1, background: c.bg, color: c.fg };
          const inner = (
            <>
              <span className="text-[0.6875rem] leading-none font-bold sm:text-xs">{code}</span>
              <span className="num text-[0.625rem] leading-none opacity-90 sm:text-[0.6875rem]">
                {n}
              </span>
            </>
          );
          const cls =
            "flex aspect-square flex-col items-center justify-center gap-0.5 rounded-[3px] text-center";
          return n > 0 ? (
            <Link
              key={code}
              href={hrefFor(code)}
              aria-label={label}
              title={label}
              className={`${cls} hover:ring-primary-deep hover:ring-2`}
              style={style}
            >
              {inner}
            </Link>
          ) : (
            <span
              key={code}
              className={cls}
              style={style}
              title={label}
              role="img"
              aria-label={label}
            >
              {inner}
            </span>
          );
        })}
      </div>
      <figcaption className="t-meta mt-3">{caption}</figcaption>
    </figure>
  );
}
