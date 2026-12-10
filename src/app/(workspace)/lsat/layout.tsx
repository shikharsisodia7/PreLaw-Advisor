import { requireUser } from "@/lib/session";

/**
 * Shared frame for the LSAT Center. The workspace section sidebar lists every LSAT page (and
 * folds into a disclosure on phones), so no second navigation is drawn here. Each page also
 * checks the session itself.
 */
export default async function LsatLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await requireUser("/lsat");
  return <div className="space-y-8">{children}</div>;
}
