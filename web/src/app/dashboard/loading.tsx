import { Skeleton } from "@/components/ui/skeleton";
import { PageBody } from "./panel";

export default function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading your dashboard">
      <div className="h-14 border-b border-[var(--line)]" />
      <PageBody>
        <Skeleton className="h-12 w-72" />
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-[182px] rounded-2xl" />
          ))}
        </div>
        <div className="grid gap-3 lg:grid-cols-3">
          <Skeleton className="h-80 rounded-2xl lg:col-span-2" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </PageBody>
    </div>
  );
}
