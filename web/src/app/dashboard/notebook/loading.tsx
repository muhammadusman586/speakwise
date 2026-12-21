import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 md:p-8" role="status" aria-busy="true">
      <span className="sr-only">Loading your notebook</span>
      <Skeleton className="h-9 w-60" />
      <Skeleton className="h-8 w-full max-w-xs" />
      <Skeleton className="h-32 rounded-xl" />
      <Skeleton className="h-32 rounded-xl" />
    </div>
  );
}
