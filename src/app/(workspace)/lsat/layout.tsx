import { requireUser } from "@/lib/session";
import { LsatNav } from "@/components/lsat/lsat-nav";

/** Shared frame for the LSAT Center. Each page also checks the session itself. */
export default async function LsatLayout({ children }: { children: React.ReactNode }) {
  await requireUser("/lsat");
  return (
    <div className="space-y-8">
      <div className="lg:hidden">
        <LsatNav />
      </div>
      {children}
    </div>
  );
}
