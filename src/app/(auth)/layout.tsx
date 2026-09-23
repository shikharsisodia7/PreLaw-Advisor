import { LogoMark } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-12 sm:py-16">
      <div className="mb-6 flex justify-center">
        <LogoMark className="h-10 w-10" />
      </div>
      <div className="border-border bg-surface shadow-card rounded-2xl border p-6 sm:p-8">
        {children}
      </div>
    </div>
  );
}
