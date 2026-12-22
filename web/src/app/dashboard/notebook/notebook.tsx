"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { Check, ChevronDown, Mic } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api, type NotebookItem } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Practice } from "./practice";

const filters = [
  { kind: "grammar", label: "Grammar" },
  { kind: "words", label: "Words" },
  { kind: "pronunciation", label: "Pronunciation" },
] as const;

const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });
const callTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

function Sources({ item }: { item: NotebookItem }) {
  return (
    <details className="group text-[13px] text-[var(--text-3)]">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 hover:text-foreground">
        <span>
          {item.count} {item.count === 1 ? "call" : "calls"} · Last seen{" "}
          <time dateTime={item.lastSeen} suppressHydrationWarning>{date.format(new Date(item.lastSeen))}</time>
        </span>
        <ChevronDown className="size-3.5 group-open:rotate-180" />
      </summary>
      <ul className="my-2 border-l pl-3">
        {item.sessions.map((session) => (
          <li key={session.id}>
            <Link className="inline-block py-1.5 text-brand-text hover:underline" href={`/sessions/${session.id}`} prefetch={false}>
              {session.title} ·{" "}
              <time dateTime={session.completedAt} suppressHydrationWarning>{callTime.format(new Date(session.completedAt))}</time>
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function Notebook({ items }: { items: NotebookItem[] | null }) {
  const { getToken } = useAuth();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [filter, setFilter] = useState<NotebookItem["kind"]>(items?.[0]?.kind ?? "grammar");
  const [active, setActive] = useState<string | null>(null);
  const [undo, setUndo] = useState<NotebookItem | null>(null);
  const [error, setError] = useState(false);

  function save(item: NotebookItem, hide: boolean) {
    setError(false);
    startTransition(async () => {
      try {
        await api(`/api/notebook/${item.id}/got-it`, {
          token: await getToken(),
          method: hide ? "PUT" : "DELETE",
          body: hide ? { sessionId: item.sessions[0].id } : undefined,
        });
        setUndo(hide ? item : null);
        if (!hide) setFilter(item.kind);
        setActive(null);
        router.refresh();
      } catch {
        setError(true);
      }
    });
  }

  if (!items) {
    return (
      <Card className="items-center py-12">
        <p role="alert">Couldn’t load your notebook.</p>
        <Button variant="outline" disabled={pending} onClick={() => startTransition(() => router.refresh())}>
          {pending ? "Loading…" : "Try again"}
        </Button>
      </Card>
    );
  }

  const rows = items.filter((item) => item.kind === filter);
  return (
    <Card className="gap-0 p-0" aria-busy={pending}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/[0.06] p-3 sm:px-5">
        <div role="group" aria-label="Filter notebook" className="flex max-w-full flex-wrap rounded-[10px] bg-ink/[0.04] p-[3px] ring-1 ring-ink/[0.06]">
          {filters.map(({ kind, label }) => (
            <button
              key={kind}
              aria-pressed={filter === kind}
              onClick={() => { setFilter(kind); setActive(null); }}
              className={cn(
                "h-8 cursor-pointer max-md:h-11 rounded-[7px] px-2 text-[13px] text-[var(--text-3)] transition-colors hover:text-foreground sm:px-3",
                filter === kind && "bg-ink/[0.08] text-foreground shadow-[inset_0_1px_0_#ffffff14]",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {undo && (
          <div role="status" className="flex items-center gap-1 text-[13px] text-muted-foreground">
            Item hidden
            <Button size="sm" variant="link" disabled={pending} onClick={() => save(undo, false)}>Undo</Button>
          </div>
        )}
      </div>
      {error && <p role="alert" className="px-5 pt-4 text-destructive">Couldn’t save your change. Try again.</p>}
      {rows.length ? (
        <ol className="divide-y divide-ink/[0.06]">
          {rows.map((item) => (
            <li key={item.id} className="p-4 sm:p-5">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0 space-y-2 [overflow-wrap:anywhere]">
                  <Sources item={item} />
                  <div className="space-y-1 text-[15px]">
                    {item.original && (
                      <p className="text-[var(--text-3)]">
                        <span className="sr-only">You said </span>
                        <del className="decoration-ink/30">{item.original}</del>
                      </p>
                    )}
                    <p className="font-semibold text-brand-text">
                      <span className="sr-only">Practise </span>{item.corrected}
                    </p>
                  </div>
                  <p dir="auto" className="text-[13px] leading-relaxed text-[var(--text-3)]">{item.detail}</p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <Button variant="outline" aria-expanded={active === item.id} onClick={() => setActive(active === item.id ? null : item.id)}>
                    <Mic /> Practise
                  </Button>
                  <Button variant="ghost" disabled={pending} onClick={() => save(item, true)}>
                    <Check /> Got it
                  </Button>
                </div>
              </div>
              {active === item.id && <Practice text={item.corrected} slow={item.kind === "pronunciation"} />}
            </li>
          ))}
        </ol>
      ) : (
        <div className="flex flex-col items-center gap-3 px-5 py-14 text-center">
          <p className="font-medium">{items.length ? "Nothing to practise here" : "Your notebook is clear"}</p>
          <p className="text-[13px] text-[var(--text-3)]">Your coach adds suggestions after each call.</p>
          <Link className={cn(buttonVariants({ size: "sm" }), "btn-brand")} href="/dashboard/practice">Start a practice call</Link>
        </div>
      )}
    </Card>
  );
}
