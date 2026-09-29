import { LogoMark } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-band-warm">
      <div className="mx-auto flex max-w-md flex-col px-4 py-12 sm:py-20">
        <div className="mb-6">
          <LogoMark className="h-10 w-10" />
        </div>
        <div className="border-rule bg-surface border-t-2 p-6 sm:p-9">{children}</div>
      </div>
    </div>
  );
}
