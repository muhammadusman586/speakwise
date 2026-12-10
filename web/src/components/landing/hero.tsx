import Link from "next/link";
import { ArrowRight, Mic, PhoneOff, PlayCircle, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarGroup } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

const bars = [10, 22, 34, 18, 40, 28, 14, 36, 24, 44, 20, 30, 16, 38, 26, 12, 32, 22, 42, 18, 28, 14, 34, 24];

function Waveform() {
  return (
    <div className="flex h-12 items-center justify-center gap-1">
      {bars.map((h, i) => (
        <span
          key={i}
          className="animate-wave w-1 rounded-full bg-primary/80"
          style={{ height: h, animationDelay: `${(i % 8) * 0.12}s` }}
        />
      ))}
    </div>
  );
}

function LiveCallMock() {
  return (
    <div className="relative mx-auto w-full max-w-5xl">
      <div className="absolute -inset-x-10 -top-10 -bottom-10 -z-10 rounded-[3rem] bg-primary/15 blur-3xl" />
      <div className="overflow-hidden rounded-2xl border bg-card shadow-2xl shadow-primary/10">
        <div className="flex items-center justify-between border-b bg-muted/40 px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-red-400" />
            <span className="size-2.5 rounded-full bg-amber-400" />
            <span className="size-2.5 rounded-full bg-emerald-400" />
          </div>
          <span className="text-xs text-muted-foreground">Job interview · Frontend Developer</span>
          <Badge variant="destructive" className="gap-1.5">
            <span className="size-1.5 rounded-full bg-current" /> LIVE 02:14
          </Badge>
        </div>

        <div className="grid gap-0 md:grid-cols-[1.4fr_1fr]">
          {/* call area */}
          <div className="flex flex-col items-center gap-6 border-b p-8 md:border-r md:border-b-0">
            <div className="relative">
              <span className="animate-pulse-ring absolute inset-0 rounded-full bg-primary/30" />
              <div className="relative flex size-20 items-center justify-center rounded-full bg-gradient-to-br from-primary to-violet-400 text-xl font-semibold text-primary-foreground">
                AI
              </div>
            </div>
            <div className="text-center">
              <p className="font-medium">Sara · Hiring manager</p>
              <p className="text-sm text-muted-foreground">Speaking…</p>
            </div>
            <Waveform />
            <div className="w-full rounded-xl border bg-muted/40 p-4 text-sm">
              <p className="text-muted-foreground">
                <span className="font-medium text-foreground">Sara:</span> Tell me about a time you had to fix a
                production bug under pressure. What did you do?
              </p>
              <p className="mt-3 text-muted-foreground">
                <span className="font-medium text-foreground">You:</span> So, um, basically last year our checkout
                page went down and I…
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-full border bg-background">
                <Mic className="size-5" />
              </span>
              <span className="flex size-11 items-center justify-center rounded-full bg-destructive text-white">
                <PhoneOff className="size-5" />
              </span>
            </div>
          </div>

          {/* live metrics */}
          <div className="flex flex-col gap-3 p-6">
            <p className="text-sm font-medium">Live signals</p>
            {[
              { label: "Pace", value: "148", unit: "wpm", note: "Good range", tone: "text-emerald-600" },
              { label: "Filler words", value: "6", unit: "this call", note: "“um”, “basically”", tone: "text-amber-600" },
              { label: "Long pauses", value: "2", unit: "> 2 sec", note: "Before answer 3", tone: "text-amber-600" },
              { label: "Clarity", value: "92%", unit: "words clear", note: "Strong", tone: "text-emerald-600" },
            ].map((m) => (
              <div key={m.label} className="rounded-xl border p-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{m.label}</span>
                  <span className={m.tone}>{m.note}</span>
                </div>
                <p className="mt-1 text-2xl font-semibold tracking-tight">
                  {m.value} <span className="text-sm font-normal text-muted-foreground">{m.unit}</span>
                </p>
              </div>
            ))}
            <div className="flex items-start gap-2 rounded-xl bg-primary/10 p-3 text-xs text-primary">
              <Sparkles className="mt-0.5 size-3.5 shrink-0" />
              Tip: start with the situation in one sentence, then say what <em>you</em> did.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="bg-grid absolute inset-0 -z-20 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_70%)]" />
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-8 px-4 pt-16 pb-20 text-center sm:px-6 sm:pt-24 lg:px-8">
        <Link href="#features">
          <Badge variant="outline" className="h-7 gap-2 rounded-full bg-background px-1 pr-3 text-sm font-normal">
            <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">New</span>
            Live AI voice calls with instant feedback
            <ArrowRight className="size-3.5" />
          </Badge>
        </Link>

        <h1 className="max-w-4xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
          Speak English with confidence in every{" "}
          <span className="bg-gradient-to-r from-primary to-violet-400 bg-clip-text text-transparent">
            interview, call and viva
          </span>
        </h1>

        <p className="max-w-2xl text-lg text-muted-foreground text-pretty">
          Practise out loud with an AI that plays your interviewer, client or examiner. After every call you get a
          clear report on filler words, pace, pauses, grammar and how well you answered.
        </p>

        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href="/sign-up" className={cn(buttonVariants({ size: "lg" }), "h-11 px-6 text-base")}>
            Start a free practice call <ArrowRight data-icon="inline-end" />
          </Link>
          <Link href="#how-it-works" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 px-6 text-base")}>
            <PlayCircle data-icon="inline-start" /> See how it works
          </Link>
        </div>

        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <AvatarGroup>
            {["AK", "FS", "HR", "ZM", "UA"].map((i) => (
              <Avatar key={i} className="ring-2 ring-background">
                <AvatarFallback className="bg-primary/10 text-xs text-primary">{i}</AvatarFallback>
              </Avatar>
            ))}
          </AvatarGroup>
          <span>
            Built for <span className="font-medium text-foreground">students & professionals</span> who learned
            English as a second language
          </span>
        </div>

        <div className="mt-8 w-full">
          <LiveCallMock />
        </div>
      </div>
    </section>
  );
}
