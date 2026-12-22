import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-6 py-10" aria-busy="true" aria-label="Loading your dashboard">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-44 rounded-xl" />
      <Skeleton className="h-14" />
      <Skeleton className="h-14" />
    </div>
  );
}
