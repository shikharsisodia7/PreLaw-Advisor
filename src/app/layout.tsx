import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import "./globals.css";

const body = Figtree({ subsets: ["latin"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3000"),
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
    { media: "(prefers-color-scheme: light)", color: "#a9ddfb" },
    { media: "(prefers-color-scheme: dark)", color: "#24486b" },
  ],
};

// Applies the saved/system theme before first paint (no flash of the wrong theme).
const themeScript = `(function(){try{var t=localStorage.getItem('pla-theme');var d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;if(d)document.documentElement.classList.add('dark');}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={body.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-dvh flex-col antialiased">
        <a
          href="#main"
          className="sr-only-focusable bg-primary text-on-primary fixed top-2 left-2 z-50 rounded-full px-4 py-2 text-sm font-bold"
        >
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
