import Link from "next/link";

export type JourneyStage = {
  title: string;
  body: string;
  links: { href: string; label: string }[];
};

/**
 * The four stages of the journey as one panel: a deep slate field divided into four columns by
 * thin rules, each with a large numeral, a heading, a short explanation and its links. On narrow
 * screens the columns stack and the rules run across.
 */
export function JourneyPanel({
  stages,
  labelledBy,
}: Readonly<{ stages: JourneyStage[]; labelledBy: string }>) {
  return (
    <ol
      aria-labelledby={labelledBy}
      className="field-slate grid grid-cols-1 px-6 py-4 sm:px-10 md:grid-cols-2 md:py-10 xl:grid-cols-4 xl:px-6 xl:py-14"
    >
      {stages.map((s, i) => (
        <li
          key={s.title}
          className="journey-col min-w-0 border-white/30 py-8 md:px-6 xl:px-8 xl:py-2 [&+&]:border-t md:[&+&]:border-t-0 xl:[&+&]:border-l md:[&:nth-child(even)]:border-l"
        >
          <p
            aria-hidden
            className="text-slate-accent text-[4.5rem] leading-none font-extrabold tracking-[-0.04em] tabular-nums sm:text-[5.5rem]"
          >
            {i + 1}
          </p>
          <h3 className="mt-5 text-[1.625rem] leading-tight font-bold tracking-[-0.015em]">
            <span className="sr-only">Stage {i + 1}: </span>
            {s.title}
          </h3>
          <p className="mt-3 text-[1rem] leading-relaxed text-white/90">{s.body}</p>
          <ul className="mt-5 space-y-2.5">
            {s.links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="text-[0.9688rem] font-semibold text-white underline decoration-white/50 underline-offset-[5px] hover:decoration-white hover:decoration-2"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
