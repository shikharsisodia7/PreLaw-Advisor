import { MiniBar, MiniRange } from "./mini-range";

type D = {
  name: string;
  lsat_25: number | null;
  lsat_50: number | null;
  lsat_75: number | null;
  gpa_25: string | number | null;
  gpa_50: string | number | null;
  gpa_75: string | number | null;
  ft_resident_tuition: string | number | null;
  first_time_pass_pct: string | number | null;
  acceptance_rate: string | number | null;
};

const n = (v: string | number | null) => (v === null ? null : Number(v));

/**
 * The compared schools on one shared scale per measure, so a difference is visible before it is
 * read. It describes each school's published figures and never orders or scores the schools.
 */
export function CompareCharts({ schools }: Readonly<{ schools: D[] }>) {
  const blocks: {
    title: string;
    note: string;
    render: (d: D) => { label: string; bar: React.ReactNode } | null;
  }[] = [
    {
      title: "Median LSAT",
      note: "25th to 75th percentile band and median, scale 140–180",
      render: (d) =>
        d.lsat_50 === null
          ? null
          : {
              label: `${d.lsat_50} (${d.lsat_25}–${d.lsat_75})`,
              bar: (
                <MiniRange
                  p25={d.lsat_25}
                  p50={d.lsat_50}
                  p75={d.lsat_75}
                  scale={{ min: 140, max: 180 }}
                />
              ),
            },
    },
    {
      title: "Median GPA",
      note: "25th to 75th percentile band and median, scale 2.80–4.10",
      render: (d) =>
        d.gpa_50 === null
          ? null
          : {
              label: `${n(d.gpa_50)!.toFixed(2)} (${n(d.gpa_25)?.toFixed(2)}–${n(d.gpa_75)?.toFixed(2)})`,
              bar: (
                <MiniRange
                  p25={n(d.gpa_25)}
                  p50={n(d.gpa_50)}
                  p75={n(d.gpa_75)}
                  scale={{ min: 2.8, max: 4.1 }}
                />
              ),
            },
    },
    {
      title: "Resident tuition, full-time",
      note: "Per year, scale $0–$90,000",
      render: (d) =>
        d.ft_resident_tuition === null
          ? null
          : {
              label: `$${Math.round(Number(d.ft_resident_tuition)).toLocaleString("en-US")}`,
              bar: <MiniBar value={n(d.ft_resident_tuition)} scale={{ min: 0, max: 90000 }} />,
            },
    },
    {
      title: "Acceptance rate",
      note: "Share of applicants offered admission, scale 0–100%",
      render: (d) =>
        d.acceptance_rate === null
          ? null
          : {
              label: `${n(d.acceptance_rate)!.toFixed(1)}%`,
              bar: <MiniBar value={n(d.acceptance_rate)} scale={{ min: 0, max: 100 }} />,
            },
    },
    {
      title: "First-time bar passage",
      note: "Scale 0–100%",
      render: (d) =>
        d.first_time_pass_pct === null
          ? null
          : {
              label: `${n(d.first_time_pass_pct)!.toFixed(1)}%`,
              bar: <MiniBar value={n(d.first_time_pass_pct)} scale={{ min: 0, max: 100 }} />,
            },
    },
  ];
  return (
    <section
      aria-labelledby="charts-h"
      className="border-border bg-surface rounded-lg border p-5 sm:p-6"
    >
      <h2 id="charts-h" className="t-h3">
        On one scale
      </h2>
      <div className="mt-5 grid gap-x-10 gap-y-8 lg:grid-cols-2">
        {blocks.map((b) => (
          <figure key={b.title}>
            <figcaption>
              <span className="text-[0.9375rem] font-bold">{b.title}</span>
              <span className="text-fg-muted block text-xs">{b.note}</span>
            </figcaption>
            <ul className="mt-3 space-y-3">
              {schools.map((s) => {
                const r = b.render(s);
                return (
                  <li
                    key={s.name}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto]"
                  >
                    <span className="order-1 leading-tight font-medium">{s.name}</span>
                    {r ? (
                      <>
                        <span className="order-3 col-span-2 min-w-0 sm:order-2 sm:col-span-1">
                          {r.bar}
                        </span>
                        <span className="num text-fg-muted order-2 whitespace-nowrap sm:order-3">
                          {r.label}
                        </span>
                      </>
                    ) : (
                      <span className="text-fg-muted order-2 italic sm:col-span-2">
                        Not reported
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </figure>
        ))}
      </div>
    </section>
  );
}
