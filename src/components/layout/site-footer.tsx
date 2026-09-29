import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";
import { NAV_GROUPS } from "./nav-data";

export function SiteFooter() {
  return (
    <footer className="mt-auto bg-[#1f1f1f] text-white">
      <div className="page-x py-14">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="max-w-md space-y-4">
            <div className="flex items-center gap-3">
              <LogoMark className="h-8 w-8" />
              <span className="font-serif text-xl">PreLaw Advisor</span>
            </div>
            <p className="text-sm leading-relaxed text-white/80">
              PreLaw Advisor is an independent educational planning tool and is not affiliated with,
              endorsed by, or sponsored by Santa Clara University, the American Bar Association,
              LSAC, or any law school.
            </p>
            <p className="text-[0.8125rem] leading-relaxed text-white/65">
              Information here is educational and for planning only. It is not legal advice and does
              not predict or guarantee admission.
            </p>
          </div>
          <div className="grid gap-8 sm:grid-cols-3">
            {NAV_GROUPS.map((g) => (
              <nav key={g.key} aria-label={g.label}>
                <p className="t-eyebrow border-b border-white/25 pb-2 text-white">{g.label}</p>
                <ul className="mt-3 space-y-2.5 text-[0.9375rem]">
                  {g.links.map((l) => (
                    <li key={l.href}>
                      <Link
                        className="text-white/85 underline-offset-4 hover:text-white hover:underline"
                        href={l.href}
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-white/20 pt-6 text-[0.8125rem] text-white/70">
          <p>Figures come from official ABA disclosures and each school&rsquo;s own website.</p>
          <ul className="flex gap-6">
            <li>
              <Link className="underline-offset-4 hover:text-white hover:underline" href="/privacy">
                Privacy
              </Link>
            </li>
            <li>
              <Link className="underline-offset-4 hover:text-white hover:underline" href="/terms">
                Terms of use
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
