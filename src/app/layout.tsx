import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Figtree } from "next/font/google";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { ThemeSync } from "@/components/layout/theme-toggle";
import "./globals.css";

// One geometric sans for headings and text, as application portals use.
const sans = Figtree({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.BETTER_AUTH_URL || "http://localhost:3000"),
  title: {
    default: "PreLaw Advisor — law school research & application planning",
    template: "%s · PreLaw Advisor",
  },
  description:
    "Research every ABA-approved law school with official, source-cited data, then plan and track your applications, essays, recommendations, deadlines and costs in one private workspace.",
  applicationName: "PreLaw Advisor",
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#151313" },
  ],
};

// Applies the saved/system theme before first paint (no flash of the wrong theme). React owns
// <html>, and when it has to render the page again on the client (a hydration error, or a 404
// streamed after the shell) it resets the element's class, dropping "dark" mid-page. The
// observer puts the chosen theme back before the next paint; the theme toggle updates the choice
// in `window.__plaDark` first, so its own change is kept.
const themeScript = `(function(){var e=document.documentElement,d=false;try{var t=localStorage.getItem('pla-theme');d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;}catch(x){}window.__plaDark=d;if(d)e.classList.add('dark');new MutationObserver(function(){var w=window.__plaDark===true;if(e.classList.contains('dark')!==w)e.classList.toggle('dark',w);}).observe(e,{attributes:true,attributeFilter:['class']});})();`;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Reading the request nonce also makes every page render per request, which the CSP needs.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" className={sans.variable} suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-dvh flex-col antialiased">
        <a
          href="#main"
          className="sr-only-focusable bg-primary text-on-primary fixed top-2 left-2 z-50 rounded-md px-4 py-2 text-sm font-bold"
        >
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
        <ThemeSync />
        {/* Anonymous real-user page-speed scores on Vercel's free tier: collection pauses, and
            nothing is billed, past 10,000 events in 30 days. Described at /privacy#analytics. */}
        <SpeedInsights />
      </body>
    </html>
  );
}
