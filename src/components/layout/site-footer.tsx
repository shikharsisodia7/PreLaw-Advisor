import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";
import { NAV_GROUPS } from "./nav-data";

/**
 * Footer: a charcoal field with the site map and the independence notice, opened by a red rule
 * and closed by a thin legal strip.
 */
export function SiteFooter() {
  return (
    <footer className="mt-auto">
      <div className="border-primary border-t-4 bg-[#1f1f1f] text-white">
        <div className="page-x py-14">
          <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="max-w-md space-y-4">
              <div className="flex items-center gap-3">
                <LogoMark size={56} />
                <span className="text-2xl font-extrabold tracking-[-0.02em]">
                  PreLaw Advisor
                </span>
              </div>
              <p className="text-[0.9375rem] leading-relaxed text-white/85">
                PreLaw Advisor is an independent educational planning tool and is not affiliated
                with, endorsed by, or sponsored by Santa Clara University, the American Bar
                Association, LSAC, or any law school.
              </p>
              <p className="text-sm leading-relaxed text-white/70">
                Information here is educational and for planning only. It is not legal advice and
                does not predict or guarantee admission.
              </p>
            </div>
            <div className="grid gap-8 sm:grid-cols-2 xl:grid-cols-4">
              {NAV_GROUPS.map((g) => (
                <nav key={g.key} aria-label={g.label}>
                  <p className="t-eyebrow text-white/70">{g.label}</p>
                  <ul className="mt-4 space-y-3 text-[0.9375rem]">
                    {/* "Report an issue" is in the bar below, so it is not repeated here. */}
                    {g.links
                      .filter((l) => l.href !== "/report")
                      .map((l) => (
                        <li key={l.href}>
                          <Link className="text-white/90 hover:underline" href={l.href}>
                            {l.label}
                          </Link>
                        </li>
                      ))}
                  </ul>
                </nav>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="bg-[#141414] text-white/80">
        <div className="page-x flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4 text-sm">
          <p>Figures come from official ABA disclosures and each school&rsquo;s own website.</p>
          <ul className="flex gap-6">
            <li>
              <Link className="font-semibold hover:underline" href="/report">
                Report an issue
              </Link>
            </li>
            <li>
              <Link className="hover:underline" href="/privacy">
                Privacy
              </Link>
            </li>
            <li>
              <Link className="hover:underline" href="/terms">
                Terms of use
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
