import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";

export function SiteFooter() {
  return (
    <footer className="border-border bg-surface mt-16 border-t">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <LogoMark className="h-7 w-7" />
            <span className="font-serif text-lg font-semibold">PreLaw Advisor</span>
          </div>
          <p className="text-fg-muted max-w-md text-sm">
            PreLaw Advisor is an independent educational planning tool and is not affiliated with,
            endorsed by, or sponsored by Santa Clara University, the American Bar Association, LSAC,
            or any law school.
          </p>
          <p className="text-fg-muted max-w-md text-xs">
            Information here is educational and for planning only. It is not legal advice and does
            not predict or guarantee admission.
          </p>
        </div>
        <nav aria-label="Explore" className="text-sm">
          <p className="mb-2 font-semibold">Explore</p>
          <ul className="text-fg-muted space-y-1.5">
            <li>
              <Link className="hover:text-fg" href="/schools">
                School directory
              </Link>
            </li>
            <li>
              <Link className="hover:text-fg" href="/compare">
                Compare schools
              </Link>
            </li>
            <li>
              <Link className="hover:text-fg" href="/methodology">
                Data sources &amp; methods
              </Link>
            </li>
          </ul>
        </nav>
        <nav aria-label="About" className="text-sm">
          <p className="mb-2 font-semibold">About</p>
          <ul className="text-fg-muted space-y-1.5">
            <li>
              <Link className="hover:text-fg" href="/about">
                About PreLaw Advisor
              </Link>
            </li>
            <li>
              <Link className="hover:text-fg" href="/privacy">
                Privacy
              </Link>
            </li>
            <li>
              <Link className="hover:text-fg" href="/terms">
                Terms of use
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
