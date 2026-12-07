import { SkeletonRows } from "@/components/ui/states";

/**
 * Skeleton shown while a workspace page renders. Each `loading.tsx` that uses it sits on a
 * segment with no dynamic children: a boundary above `[id]` routes would start streaming
 * before `notFound()` runs and turn unknown records into 200 responses.
 */
export function WorkspaceLoading() {
  return (
    <div>
      <div className="skeleton mb-6 h-9 w-56" />
      <SkeletonRows rows={5} />
    </div>
  );
}
