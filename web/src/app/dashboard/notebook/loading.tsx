import { Skeleton } from "@/components/ui/skeleton";
import { PageBody } from "../panel";

export default function Loading() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Loading your notebook</span>
      <div className="h-14 border-b border-[var(--line)]" />
      <PageBody>
        <Skeleton className="h-6 w-44" />
        <Skeleton className="h-9 w-full max-w-xs" />
        <div className="flex flex-col gap-3">
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
        </div>
      </PageBody>
    </div>
  );
}
