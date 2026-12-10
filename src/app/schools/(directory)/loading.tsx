import { SkeletonRows } from "@/components/ui/states";

export default function Loading() {
  return (
    <div className="bg-band pb-24">
      <div className="field-hero masthead">
        <div className="page-x pt-7 pb-12">
          <p className="t-eyebrow text-field-accent">Explore</p>
          <h1 className="t-h1 mt-3">Law school directory</h1>
          <div className="bg-surface mt-8 h-14 max-w-4xl rounded-full" aria-hidden />
        </div>
      </div>
      <div className="page-x grid grid-cols-1 gap-x-8 gap-y-6 pt-8 lg:grid-cols-[16.5rem_minmax(0,1fr)]">
        <div className="border-border bg-surface hidden h-96 rounded-lg border lg:block" />
        <div className="min-w-0">
          <div className="skeleton mb-6 h-9 w-56 rounded-md" />
          <SkeletonRows rows={8} />
        </div>
      </div>
    </div>
  );
}
