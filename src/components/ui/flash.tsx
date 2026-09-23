import { CheckCircle2, AlertCircle } from "lucide-react";

/** Status message passed back from a form submission via ?ok= / ?error=. */
export function FlashMessage({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) as string | undefined;
  const okMsg = one("ok");
  const err = one("error");
  if (!okMsg && !err) return null;
  const text = (err ?? okMsg ?? "").slice(0, 200);
  return err ? (
    <div role="alert" className="mb-4 flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {text}
    </div>
  ) : (
    <div role="status" className="mb-4 flex items-start gap-2 rounded-lg border border-success/30 bg-success-soft px-4 py-3 text-sm text-success">
      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {text}
    </div>
  );
}
