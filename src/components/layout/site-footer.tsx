import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";
import { NAV_GROUPS } from "./nav-data";

/**
 * Footer: a light source-list pane with the site map and the independence notice, closed by a
 * metal status bar in the manner of a desktop browser.
 */
export function SiteFooter() {
  return (
    <footer className="mt-auto">
      <div className="bg-band border-border-strong border-t">
        <div className="page-x py-10">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="max-w-md space-y-3">
              <div className="flex items-center gap-2.5">
                <LogoMark className="h-7 w-7" />
                <span className="text-base font-semibold">PreLaw Advisor</span>
              </div>
              <p className="text-fg text-[0.8125rem] leading-relaxed">
                PreLaw Advisor is an independent educational planning tool and is not affiliated
                with, endorsed by, or sponsored by Santa Clara University, the American Bar
                Association, LSAC, or any law school.
              </p>
              <p className="text-fg-muted text-[0.75rem] leading-relaxed">
                Information here is educational and for planning only. It is not legal advice and
                does not predict or guarantee admission.
              </p>
            </div>
            <div className="grid gap-8 sm:grid-cols-3">
              {NAV_GROUPS.map((g) => (
                <nav key={g.key} aria-label={g.label}>
                  <p className="t-eyebrow text-fg-muted">{g.label}</p>
                  <ul className="mt-3 space-y-2 text-[0.8125rem]">
                    {g.links.map((l) => (
                      <li key={l.href}>
                        <Link
                          className="text-primary hover:text-primary-strong hover:underline"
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
        </div>
      </div>
      <div className="chrome border-t">
        <div className="page-x flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-1.5 text-[0.75rem]">
          <p>Figures come from official ABA disclosures and each school&rsquo;s own website.</p>
          <ul className="flex gap-4">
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
