import Link from "next/link";
import { ArrowRight, Mic, PhoneOff, Sparkles } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Container } from "./frame";
import { HeroShowcase } from "./hero-showcase";

const wave = [6, 12, 20, 14, 26, 18, 32, 22, 14, 28, 36, 24, 16, 30, 20, 12, 24, 34, 18, 26, 14, 22, 10, 18, 8];

function Waveform() {
  return (
    <div className="flex h-10 items-center justify-center gap-[3px]">
      {wave.map((h, i) => (
        <span
          key={i}
          className="animate-wave w-[3px] rounded-full bg-gradient-to-b from-[#a8a7ff] to-[#4ea7fc]"
          style={{ height: h, animationDelay: `${(i % 7) * 0.12}s`, opacity: 0.35 + (h / 36) * 0.65 }}
        />
      ))}
    </div>
  );
}

function Orb() {
  return (
    <div className="relative flex size-[210px] items-center justify-center">
      <span className="animate-pulse-ring absolute inset-6 rounded-full border border-[#7170ff]/40" />
      <span className="animate-pulse-ring absolute inset-6 rounded-full border border-[#4ea7fc]/30 [animation-delay:0.9s]" />
      <div className="orb animate-breathe size-[168px]">
        <span className="grain" />
      </div>
    </div>
  );
}

function Line({ who, children, you }: { who: string; children: React.ReactNode; you?: boolean }) {
  return (
    <div className="flex gap-3">
      <span
        className={cn(
          "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
          you ? "bg-primary text-primary-foreground" : "bg-[#7170ff]/20 text-brand-text ring-1 ring-[#7170ff]/30",
        )}
      >
        {who[0]}
      </span>
      <div>
        <p className="text-[12px] font-medium text-[var(--text-4)]">{who}</p>
        <p className="mt-0.5 text-[14px] leading-relaxed text-[var(--text-2)]">{children}</p>
      </div>
    </div>
  );
}

const filler = "rounded-[4px] bg-amber-400/15 px-1 text-amber-600 dark:text-amber-300 ring-1 ring-amber-400/25";

function ProductShot() {
  return (
    <div className="product-frame p-[7px]">
      <div className="overflow-hidden rounded-[10px] border border-ink/[0.06] bg-surface">
        <div className="flex h-11 items-center justify-between border-b border-ink/[0.06] px-4">
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-ink/10" />
            <span className="size-2.5 rounded-full bg-ink/10" />
            <span className="size-2.5 rounded-full bg-ink/10" />
          </div>
          <p className="text-[12.5px] text-[var(--text-3)]">
            Mock interview <span className="mx-1.5 text-[var(--text-4)]">/</span>
            <span className="text-[var(--text-2)]">Sara, hiring manager</span>
          </p>
          <span className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--text-3)]">
            <span className="size-1.5 animate-pulse rounded-full bg-[#eb5757]" /> 02:14
          </span>
        </div>

        <div className="grid md:grid-cols-[1fr_1.15fr]">
          <div className="relative flex flex-col items-center justify-center gap-5 border-ink/[0.06] px-6 py-10 md:border-r">
            <div className="bg-dots absolute inset-0 [mask-image:radial-gradient(circle_at_center,black,transparent_70%)]" />
            <div className="relative"><Orb /></div>
            <div className="relative text-center">
              <p className="text-[15px] font-medium">Sara is listening</p>
              <p className="mt-1 text-[13px] text-[var(--text-3)]">Question 4 of 6 · Behavioural</p>
            </div>
            <div className="relative w-full max-w-[260px]"><Waveform /></div>
            <div className="relative flex gap-2">
              <span className="flex size-9 items-center justify-center rounded-full bg-ink/[0.06] ring-1 ring-ink/10">
                <Mic className="size-4 text-[var(--text-2)]" />
              </span>
              <span className="flex h-9 items-center gap-2 rounded-full bg-[#eb5757]/15 px-4 text-[13px] font-medium text-danger-text ring-1 ring-[#eb5757]/30">
                <PhoneOff className="size-3.5" /> End call
              </span>
            </div>
          </div>

          <div className="flex flex-col text-left">
            <div className="flex flex-1 flex-col gap-5 p-6">
              <Line who="Sara">Tell me about a time you fixed a production bug under pressure.</Line>
              <Line who="You" you>
                So, <mark className={filler}>um</mark>, <mark className={filler}>basically</mark> last year our checkout page went
                down on a Friday evening and I…
              </Line>
              <div className="ml-9 flex items-start gap-2.5 rounded-lg border border-[#7170ff]/25 bg-[#7170ff]/[0.07] p-3">
                <Sparkles className="mt-0.5 size-3.5 shrink-0 text-brand-text" />
                <p className="text-[13px] leading-relaxed text-[var(--text-2)]">
                  Strong start. Drop “basically” and lead with the result: <span className="text-foreground">“I restored checkout in 40 minutes.”</span>
                </p>
              </div>
            </div>
            <div className="grid grid-cols-3 border-t border-ink/[0.06]">
              {[
                { label: "Pace", value: "148", unit: "wpm", note: "In range", tone: "text-emerald-600 dark:text-emerald-400", bar: 72, c: "bg-emerald-400" },
                { label: "Fillers", value: "6", unit: "so far", note: "Watch it", tone: "text-amber-600 dark:text-amber-300", bar: 45, c: "bg-amber-300" },
                { label: "Clarity", value: "92", unit: "%", note: "Strong", tone: "text-emerald-600 dark:text-emerald-400", bar: 92, c: "bg-emerald-400" },
              ].map((m, i) => (
                <div key={m.label} className={cn("px-5 py-4", i > 0 && "border-l border-ink/[0.06]")}>
                  <div className="flex items-center justify-between">
                    <p className="text-[12px] text-[var(--text-3)]">{m.label}</p>
                    <p className={cn("text-[11px]", m.tone)}>{m.note}</p>
                  </div>
                  <p className="mt-1 text-[26px] font-semibold tracking-[-0.03em] tabular-nums">
                    {m.value}
                    <span className="ml-1 text-[12px] font-normal tracking-normal text-[var(--text-4)]">{m.unit}</span>
                  </p>
                  <div className="mt-2 h-[3px] overflow-hidden rounded-full bg-ink/[0.06]">
                    <div className={cn("h-full rounded-full", m.c)} style={{ width: `${m.bar}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const code = [
  "function isValid(s) {",
  "  const stack = [];",
  "  const pairs = { ')': '(', ']': '[', '}': '{' };",
  "  for (const ch of s) {",
  "    if (pairs[ch]) stack.pop();",
  "    else stack.push(ch);",
  "  }",
  "  return stack.length === 0;",
  "}",
];

function CodeShot() {
  return (
    <div className="product-frame p-[7px]">
      <div className="overflow-hidden rounded-[10px] border border-ink/[0.06] bg-surface">
        <div className="flex h-11 items-center justify-between border-b border-ink/[0.06] px-4">
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-ink/10" />
            <span className="size-2.5 rounded-full bg-ink/10" />
            <span className="size-2.5 rounded-full bg-ink/10" />
          </div>
          <p className="text-[12.5px] text-[var(--text-3)]">
            Code mentor <span className="mx-1.5 text-[var(--text-4)]">/</span>
            <span className="text-[var(--text-2)]">Valid brackets</span>
          </p>
          <span className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--text-3)]">
            <span className="size-1.5 animate-pulse rounded-full bg-[#eb5757]" /> 06:41
          </span>
        </div>

        <div className="grid md:min-h-[473px] md:grid-cols-[1.15fr_1fr]">
          <div className="flex flex-col border-ink/[0.06] text-left md:border-r">
            <pre className="flex-1 overflow-x-auto py-6 font-mono text-[13px] leading-[2]">
              {code.map((line, n) => (
                <div key={n} className={cn("flex pr-4", n === 4 && "bg-amber-400/10")}>
                  <span className="w-10 shrink-0 pr-3 text-right text-[var(--text-4)] select-none">{n + 1}</span>
                  <span className={n === 4 ? "text-amber-700 dark:text-amber-200" : "text-[var(--text-2)]"}>{line}</span>
                </div>
              ))}
            </pre>
            <div className="flex items-center justify-between border-t border-ink/[0.06] px-5 py-3 font-mono text-[12px]">
              <span className="text-[var(--text-3)]">Tests</span>
              <span className="text-amber-600 dark:text-amber-300">3 of 4 passed · fails on &quot;([)]&quot;</span>
            </div>
          </div>
          <div className="flex flex-col gap-5 p-6 text-left">
            <Line who="Mentor">Your test fails on &quot;([)]&quot;. Look at line 5. What do you pop, and do you check it?</Line>
            <Line who="You" you>Oh, I pop without comparing. I should check it matches the opening bracket.</Line>
            <div className="ml-9 flex items-start gap-2.5 rounded-lg border border-[#7170ff]/25 bg-[#7170ff]/[0.07] p-3">
              <Sparkles className="mt-0.5 size-3.5 shrink-0 text-brand-text" />
              <p className="text-[13px] leading-relaxed text-[var(--text-2)]">
                Hint, not the answer. Pattern: <span className="text-foreground">Stack</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <section className="relative isolate pt-20 pb-10 sm:pt-28">
      <div aria-hidden className="hero-glow pointer-events-none absolute inset-x-0 top-0 -z-10 h-[900px]" />
      <div aria-hidden className="grain pointer-events-none absolute inset-x-0 top-0 -z-10 h-[900px] opacity-[0.04] [mask-image:linear-gradient(to_bottom,black_40%,transparent)]" />
      <Container className="flex flex-col items-center text-center">
        <Link
          href="#features"
          className="animate-rise flex items-center gap-2 rounded-full border border-ink/10 bg-ink/[0.03] py-1 pr-3 pl-1 text-[13px] text-[var(--text-2)] backdrop-blur transition-colors hover:border-ink/20"
        >
          <span className="rounded-full bg-[#7170ff]/20 px-2 py-0.5 text-[11.5px] font-medium text-brand-text">New</span>
          Code mentor: solve problems out loud
          <ArrowRight className="size-3.5 text-[var(--text-3)]" />
        </Link>
        <h1 className="display text-gradient animate-rise mt-8 max-w-[920px] text-[46px] [animation-delay:80ms] sm:text-[72px] lg:text-[80px]">
          Practise the conversations that get you hired
        </h1>
        <p className="animate-rise mt-6 max-w-[560px] text-[17px] leading-relaxed text-[var(--text-3)] [animation-delay:160ms] sm:text-[19px]">
          Talk through interviews, client calls and coding problems with an AI. Get told exactly what to fix.
        </p>
        <div className="animate-rise mt-10 flex flex-wrap justify-center gap-3 [animation-delay:240ms]">
          <Link href="/sign-up" className={cn(buttonVariants({ size: "lg" }), "btn-brand h-11 px-5 text-[15px]")}>
            Start a practice call
          </Link>
          <Link href="#how-it-works" className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "btn-quiet h-11 px-5 text-[15px]")}>
            See how it works
          </Link>
        </div>
        <p className="animate-rise mt-5 text-[13px] text-[var(--text-4)] [animation-delay:300ms]">Free plan · No card needed · Works in your browser</p>

        <div className="animate-rise relative mt-16 w-full max-w-[1080px] [animation-delay:400ms]">
          <div aria-hidden className="absolute -inset-x-20 -top-24 -z-10 h-72 bg-[radial-gradient(ellipse_at_center,#7170ff40,transparent_65%)] blur-2xl" />
          <HeroShowcase speaking={<ProductShot />} coding={<CodeShot />} />
        </div>

      </Container>
    </section>
  );
}
