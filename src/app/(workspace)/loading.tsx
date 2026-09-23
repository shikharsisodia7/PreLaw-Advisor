import { SkeletonRows } from "@/components/ui/states";

export default function Loading() {
  return (
    <div>
      <div className="skeleton mb-6 h-9 w-56" />
      <SkeletonRows rows={5} />
    </div>
  );
}
