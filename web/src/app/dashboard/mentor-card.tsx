import Link from "next/link";
import { ArrowRight, Check, Code2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { MentorProgress } from "@/lib/api";
import { cn } from "@/lib/utils";

export function MentorCard({ progress }: { progress: MentorProgress | null }) {
  const started = !!progress && progress.problems.some((p) => p.status !== "new");
  return (
    <Card data-name="mentor">
      <CardHeader>
        <CardDescription className="flex items-center gap-2 text-[13px] font-medium text-[#4d7c0f] dark:text-[#a3e635]">
          <Code2 className="size-3.5" /> Code mentor
        </CardDescription>
        <CardTitle className="text-[16px] font-semibold">
          {progress && started ? `${progress.solved} of ${progress.total} problems solved` : "Practise coding with a voice mentor"}
        </CardTitle>
        {progress && started && (
          <CardAction className="text-[13px] text-[var(--text-3)] tabular-nums">{progress.solvedOnOwn} on your own</CardAction>
        )}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        {progress && started ? (
          <ul className="flex flex-wrap gap-1.5" aria-label="Patterns">
            {progress.problems.map((p) => (
              <li
                key={p.problemId}
                title={p.title}
                className={cn(
                  "flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] ring-1",
                  p.status === "solved"
                    ? "bg-emerald-400/10 text-emerald-700 ring-emerald-400/30 dark:text-emerald-300"
                    : p.status === "tried"
                      ? "bg-amber-400/10 text-amber-700 ring-amber-400/30 dark:text-amber-300"
                      : "text-[var(--text-3)] ring-ink/10",
                )}
              >
                {p.status === "solved" && <Check className="size-3" strokeWidth={2.5} />}
                {p.pattern}
                <span className="sr-only">{p.status === "solved" ? "solved" : p.status === "tried" ? "tried" : "not tried"}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] leading-relaxed text-[var(--text-3)]">
            Solve short JavaScript problems while Kai talks you through them, one hint at a time. Good for interview prep.
          </p>
        )}
        {progress?.next && (
          <div className="rounded-lg border border-ink/[0.08] bg-ink/[0.03] px-3 py-2.5">
            <p className="text-[13px] font-medium text-[var(--text-3)]">Up next · {progress.next.pattern}</p>
            <p className="mt-0.5 text-[13px] font-medium">{progress.next.title}</p>
            <p className="mt-0.5 text-[13px] text-[var(--text-3)]">{progress.next.reason}</p>
          </div>
        )}
        <Link href="/mentor" className={cn(buttonVariants({ variant: "outline" }), "mt-auto w-full")}>
          Open code mentor <ArrowRight data-icon="inline-end" />
        </Link>
      </CardContent>
    </Card>
  );
}
