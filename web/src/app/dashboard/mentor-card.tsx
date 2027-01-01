import Link from "next/link";
import { ArrowRight, Check, Code2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { MentorProgress } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Panel } from "./panel";

const status = {
  solved: { tone: "ok", label: "solved" },
  tried: { tone: "wait", label: "tried" },
  new: { tone: undefined, label: "not tried" },
};

export function MentorCard({ progress }: { progress: MentorProgress | null }) {
  const started = !!progress && progress.problems.some((p) => p.status !== "new");

  return (
    <Panel
      name="mentor"
      className="md:col-span-2 xl:col-span-1"
      title={
        <span className="flex items-center gap-2">
          <Code2 className="icon text-[var(--tone-green)]" />
          {progress && started
            ? `${progress.solved} of ${progress.total} problems solved`
            : "Practise coding with a voice mentor"}
        </span>
      }
      description="Code mentor"
      action={progress && started && <span className="pill">{progress.solvedOnOwn} on your own</span>}
    >
      {progress && started ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Patterns">
          {progress.problems.map((p) => (
            <li key={p.problemId} title={p.title} className="pill" data-tone={status[p.status].tone}>
              {p.status === "solved" && <Check className="size-3" strokeWidth={2.5} />}
              {p.pattern}
              <span className="sr-only">{status[p.status].label}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] leading-relaxed text-[var(--text-3)]">
          Solve short JavaScript problems while Kai talks you through them, one hint at a time. Good for interview prep.
        </p>
      )}
      {progress?.next && (
        <div className="column flex-1">
          <div className="item flex-1">
            <p className="text-[13px] text-[var(--text-3)]">Up next · {progress.next.pattern}</p>
            <p className="mt-1 text-[14px] font-medium">{progress.next.title}</p>
            <p className="mt-0.5 text-[13px] text-[var(--text-3)]">{progress.next.reason}</p>
          </div>
        </div>
      )}
      <Link href="/mentor" className={cn(buttonVariants({ variant: "ghost" }), "btn-quiet mt-auto w-full")}>
        Open code mentor <ArrowRight data-icon="inline-end" />
      </Link>
    </Panel>
  );
}
