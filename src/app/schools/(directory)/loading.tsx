import { SkeletonRows } from "@/components/ui/states";

export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="skeleton mb-6 h-10 w-72" />
      <SkeletonRows rows={8} />
    </div>
  );
}
