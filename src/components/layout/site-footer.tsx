import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";
import { DIRECTORY_LINK, NAV_GROUPS, UTILITY_GROUPS } from "./nav-data";

/**
 * Footer: a charcoal field opened by a red rule. The brand and the independence notice sit on
 * top, the site map runs underneath in one row of columns (one per primary menu), and a thin
 * legal strip closes the page.
 */
export function SiteFooter() {
  const advisors = UTILITY_GROUPS.find((g) => g.key === "advisors");
  return (
    <footer className="mt-auto">
      <div className="border-primary bg-footer border-t-4 text-white">
        <div className="page-x py-14 lg:py-16">
          <div className="flex flex-col gap-8 border-b border-white/20 pb-10 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl space-y-4">
              <Link href="/" className="inline-flex items-center gap-3">
                <LogoMark size={56} />
                <span className="text-2xl font-extrabold tracking-[-0.02em]">PreLaw Advisor</span>
              </Link>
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
            <div className="flex flex-wrap gap-3">
              <Link
                href={DIRECTORY_LINK.href}
                className="pill-light inline-flex h-11 items-center px-6 font-bold hover:opacity-90"
              >
                {DIRECTORY_LINK.label}
              </Link>
              <Link
                href="/sign-up"
                className="inline-flex h-11 items-center rounded-full border-2 border-white px-6 font-bold text-white hover:bg-white/10"
              >
                Create an account
              </Link>
            </div>
          </div>
          <div className="grid gap-x-8 gap-y-10 pt-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {[...NAV_GROUPS, ...(advisors ? [advisors] : [])].map((g) => (
              <nav key={g.key} aria-label={`${g.label} (footer)`} className="min-w-0">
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
      <div className="bg-footer-strip text-white/80">
        <div className="page-x flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4 text-sm">
          <p>Figures come from official ABA disclosures and each school&rsquo;s own website.</p>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            <li>
              <Link className="font-semibold hover:underline" href="/report">
                Report an issue
              </Link>
            </li>
            <li>
              <Link className="hover:underline" href="/for-institutions">
                For institutions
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
