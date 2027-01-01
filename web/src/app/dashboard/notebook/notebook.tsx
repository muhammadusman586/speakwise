"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { Check, ChevronDown, Mic, NotebookPen, SpellCheck, Volume2, WholeWord } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api, type NotebookItem } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Practice } from "./practice";

const filters = [
  { kind: "grammar", label: "Grammar", icon: SpellCheck },
  { kind: "words", label: "Words", icon: WholeWord },
  { kind: "pronunciation", label: "Pronunciation", icon: Volume2 },
] as const;

const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });
const callTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

function Sources({ item }: { item: NotebookItem }) {
  return (
    <details className="group text-[13px] text-[var(--text-3)]">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 hover:text-foreground">
        <span>
          {item.count} {item.count === 1 ? "call" : "calls"} · Last seen{" "}
          <time dateTime={item.lastSeen} suppressHydrationWarning>
            {date.format(new Date(item.lastSeen))}
          </time>
        </span>
        <ChevronDown className="size-3.5 group-open:rotate-180" />
      </summary>
      <ul className="my-2 border-l pl-3">
        {item.sessions.map((session) => (
          <li key={session.id}>
            <Link
              className="inline-block py-1.5 text-brand-text hover:underline"
              href={`/sessions/${session.id}`}
              prefetch={false}
            >
              {session.title} ·{" "}
              <time dateTime={session.completedAt} suppressHydrationWarning>
                {callTime.format(new Date(session.completedAt))}
              </time>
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
        <Button
          variant="ghost"
          className="btn-quiet"
          disabled={pending}
          onClick={() => startTransition(() => router.refresh())}
        >
          {pending ? "Loading…" : "Try again"}
        </Button>
      </Card>
    );
  }

  const rows = items.filter((item) => item.kind === filter);
  return (
    <div className="flex flex-col gap-6" aria-busy={pending}>
      <div className="flex min-h-[68px] flex-wrap items-center justify-between gap-3 border-y border-[var(--line)] py-3">
        <div role="group" aria-label="Filter notebook" className="tabs max-w-full">
          {filters.map(({ kind, label, icon: Icon }) => (
            <button
              key={kind}
              aria-pressed={filter === kind}
              onClick={() => {
                setFilter(kind);
                setActive(null);
              }}
              className="tab max-sm:px-2.5"
            >
              <Icon className="icon max-sm:hidden" /> {label}
            </button>
          ))}
        </div>
        {undo && (
          <div role="status" className="flex items-center gap-1 text-[13px] text-muted-foreground">
            Item hidden
            <Button size="sm" variant="link" disabled={pending} onClick={() => save(undo, false)}>
              Undo
            </Button>
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="text-[14px] text-[var(--bad-text)]">
          Couldn’t save your change. Try again.
        </p>
      )}
      {rows.length ? (
        <Card className="gap-0 p-0">
          <ol className="divide-y divide-[var(--line)]">
            {rows.map((item) => (
              <li key={item.id} className="p-4 sm:p-5">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0 space-y-2 [overflow-wrap:anywhere]">
                    <Sources item={item} />
                    <div className="space-y-1 text-[15px]">
                      {item.original && (
                        <p className="text-[var(--text-3)]">
                          <span className="sr-only">You said </span>
                          <del>{item.original}</del>
                        </p>
                      )}
                      <p className="font-medium">
                        <span className="sr-only">Practise </span>
                        {item.corrected}
                      </p>
                    </div>
                    <p dir="auto" className="text-[13px] leading-relaxed text-[var(--text-3)]">
                      {item.detail}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <Button
                      variant="ghost"
                      className="btn-quiet"
                      aria-expanded={active === item.id}
                      onClick={() => setActive(active === item.id ? null : item.id)}
                    >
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
        </Card>
      ) : (
        <Card className="items-center gap-3 px-5 py-14 text-center">
          <NotebookPen className="size-7 text-[var(--text-3)]" strokeWidth={1.5} />
          <p className="font-medium">{items.length ? "Nothing to practise here" : "Your notebook is clear"}</p>
          <p className="text-[13px] text-[var(--text-3)]">Your coach adds suggestions after each call.</p>
          <Link className={cn(buttonVariants({ size: "sm" }), "btn-brand")} href="/dashboard/practice">
            Start a practice call
          </Link>
        </Card>
      )}
    </div>
  );
}
