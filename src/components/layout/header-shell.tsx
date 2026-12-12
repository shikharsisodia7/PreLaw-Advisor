"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

/** Pages that open with a full-bleed photograph the navigation bar sits on. */
const PHOTO_HERO_PATHS = new Set(["/"]);

/**
 * The sticky site header. On pages that open with a photograph, the navigation bar starts
 * transparent with white type, as part of the photograph, and turns into the white bar once
 * the page scrolls. The header's height never changes, so nothing below it moves.
 */
export function HeaderShell({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();
  const photo = PHOTO_HERO_PATHS.has(pathname);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!photo) return;
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [photo]);

  return (
    <header
      data-overlay={photo && !scrolled ? "" : undefined}
      className="site-header sticky top-0 z-40 [--header-h:4.5rem] xl:[--header-h:7.5rem]"
    >
      {children}
    </header>
  );
}
