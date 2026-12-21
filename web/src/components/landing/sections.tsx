import Link from "next/link";
import { ArrowRight, AudioLines, Code2, MessageSquareQuote, PenLine, Play, RotateCcw } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Container, DotMark, Kicker } from "./frame";
import { SectionHeading } from "./section-heading";

export function HowItWorks() {
  const steps = [
    { title: "Pick a scenario", text: "Choose a job interview, technical interview, client call or viva, and the role you want to practise for." },
    { title: "Talk out loud", text: "Have a real voice conversation. The AI stays in character, asks follow-ups and lets you interrupt." },
    { title: "Read your report", text: "See your pace, filler words, pauses, grammar fixes and the three things to practise next." },
  ];
  return (
    <section id="how-it-works" className="scroll-mt-24 py-20">
      <Container>
        <SectionHeading kicker="How it works" title={<>From nervous to ready<br />in three steps</>} />
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {steps.map((s, i) => (
            <div key={s.title} className="flex flex-col rounded-[10px] border bg-card p-7">
              <span className="font-mono text-[12px] text-primary">0{i + 1}</span>
              <h3 className="mt-10 text-[26px] font-medium tracking-tight">{s.title}</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{s.text}</p>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}

function Canvas({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-[340px] items-center justify-center overflow-hidden rounded-[10px] border bg-card p-8">
      <div className="bg-dots absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_85%)]" />
      <div className="relative w-full max-w-[420px]">{children}</div>
    </div>
  );
}

function Panel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("rounded-[10px] border bg-card shadow-[0_1px_1px_#0e15120a,0_10px_28px_-14px_#0e151229]", className)}>{children}</div>;
}

const features = [
  {
    icon: AudioLines,
    tab: "Real-time voice",
    title: "A live call, not a chatbot",
    text: "The AI speaks and listens in real time, reacts to what you say and pushes back like a real interviewer.",
    point: "Interrupt it, pause, or ask it to repeat",
    visual: (
      <Panel className="flex flex-col gap-2.5 p-4 text-[13.5px]">
        <div className="max-w-[85%] rounded-lg bg-secondary px-3 py-2">Why do you want to leave your current job?</div>
        <div className="ml-auto max-w-[85%] rounded-lg bg-primary px-3 py-2 text-primary-foreground">I want to work on bigger products and grow as a lead.</div>
        <div className="max-w-[85%] rounded-lg bg-secondary px-3 py-2">Interesting. What have you led so far?</div>
        <div className="flex items-center gap-2 pt-1 font-mono text-[11px] text-muted-foreground"><span className="size-1.5 animate-pulse rounded-full bg-primary" /> Sara is listening</div>
      </Panel>
    ),
  },
  {
    icon: MessageSquareQuote,
    tab: "Fluency and pace",
    title: "Every filler word, counted",
    text: "Each “um”, “like” and “basically” is counted per minute, next to your speaking speed and long pauses.",
    point: "Target pace of 120–160 words per minute",
    visual: (
      <Panel className="p-5">
        <p className="text-[12px] text-muted-foreground">Filler words this call</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {[["um", 4], ["basically", 3], ["like", 2], ["you know", 1]].map(([w, n]) => (
            <span key={w} className="rounded-md border bg-background px-2.5 py-1 text-[13px]">“{w}” <span className="font-mono text-[11px] text-muted-foreground">×{n}</span></span>
          ))}
        </div>
        <p className="mt-6 text-[12px] text-muted-foreground">Speaking pace</p>
        <div className="relative mt-3 h-2 rounded-full bg-gradient-to-r from-amber-300/70 via-emerald-500/70 to-amber-300/70">
          <span className="absolute top-1/2 left-[62%] size-4 -translate-y-1/2 rounded-full border-[3px] border-card bg-foreground shadow" />
        </div>
        <div className="mt-2 flex justify-between font-mono text-[11px] text-muted-foreground"><span>slow</span><span className="text-foreground">148 wpm</span><span>fast</span></div>
      </Panel>
    ),
  },
  {
    icon: PenLine,
    tab: "Grammar and structure",
    title: "Your own sentences, rewritten",
    text: "See the exact sentence you said and a clearer version. Interview answers are also checked against STAR.",
    point: "Situation, task, action, result",
    visual: (
      <Panel className="p-5">
        <p className="text-[13.5px] text-muted-foreground line-through decoration-[#eb5757]/60">I am working here since two years.</p>
        <p className="mt-1.5 text-[13.5px]">I have been working here for two years.</p>
        <div className="mt-6 grid grid-cols-4 gap-2 text-center">
          {[["S", true], ["T", true], ["A", true], ["R", false]].map(([l, ok]) => (
            <div key={l as string} className={cn("rounded-md border py-2.5 font-mono text-[13px]", ok ? "border-emerald-600/30 bg-emerald-500/8 text-emerald-600 dark:text-emerald-400" : "border-amber-600/30 bg-amber-500/10 text-amber-600 dark:text-amber-300")}>
              {l as string}
            </div>
          ))}
        </div>
        <p className="mt-3 text-[12px] text-amber-600 dark:text-amber-300">Missing: finish with the result and a number.</p>
      </Panel>
    ),
  },
  {
    icon: RotateCcw,
    tab: "Retry",
    title: "Re-answer your weakest question",
    text: "Try the hardest question again straight after the report and watch the numbers move.",
    point: "Scores you can track from call to call",
    visual: (
      <Panel className="flex items-center gap-4 p-5">
        <div className="flex-1 rounded-md border bg-background p-4">
          <p className="text-[12px] text-muted-foreground">First try</p>
          <p className="display mt-1 text-4xl">58</p>
        </div>
        <ArrowRight className="size-5 text-muted-foreground" />
        <div className="flex-1 rounded-md border border-emerald-600/30 bg-emerald-500/8 p-4">
          <p className="text-[12px] text-muted-foreground">Retry</p>
          <p className="display mt-1 text-4xl text-emerald-600 dark:text-emerald-400">81</p>
        </div>
      </Panel>
    ),
  },
  {
    icon: Play,
    tab: "Call replay",
    title: "Hear the exact moment",
    text: "Every call is recorded. Tap a filler word or a weak answer in the report and the replay jumps right to it.",
    point: "Markers on the timeline for every slip",
    visual: (
      <Panel className="p-5">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-full bg-foreground text-background"><Play className="size-4 fill-current" /></span>
          <div className="relative h-2 flex-1 rounded-full bg-secondary">
            <span className="absolute inset-y-0 left-0 w-[38%] rounded-full bg-emerald-500/70" />
            {[22, 38, 61, 80].map((x, i) => (
              <span key={x} className={cn("absolute top-1/2 size-2.5 -translate-y-1/2 rounded-full border-2 border-card", i % 2 ? "bg-amber-500" : "bg-[#eb5757]")} style={{ left: `${x}%` }} />
            ))}
          </div>
          <span className="font-mono text-[11px] text-muted-foreground">01:12</span>
        </div>
        <div className="mt-5 rounded-md border bg-background px-3 py-2.5 text-[13.5px]">
          “So, <span className="rounded bg-amber-500/15 px-1 text-amber-700 dark:text-amber-300">basically</span>, I led the move to the new billing system.”
        </div>
      </Panel>
    ),
  },
  {
    icon: Code2,
    tab: "Code mentor",
    title: "Solve coding problems out loud",
    text: "Talk through a problem with a voice mentor that reads your code, runs the tests and gives hints, not answers.",
    point: "Tracks the patterns you have mastered",
    visual: (
      <Panel className="overflow-hidden">
        <pre className="overflow-x-auto border-b bg-background px-4 py-3 font-mono text-[12px] leading-relaxed text-muted-foreground">{`function pairSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    if (seen.has(target - nums[i])) return [seen.get(target - nums[i]), i];
    seen.set(nums[i], i);
  }
}`}</pre>
        <div className="flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between text-[12.5px]">
            <span className="text-muted-foreground">Tests</span>
            <span className="font-mono text-lime-700 dark:text-lime-400">4 of 4 passed</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {["Hash map", "Stack", "Sliding window"].map((p, i) => (
              <span key={p} className={cn("rounded-md border px-2.5 py-1 text-[12px]", i < 2 ? "border-lime-600/30 bg-lime-500/10 text-lime-700 dark:text-lime-400" : "bg-background text-muted-foreground")}>{p}</span>
            ))}
          </div>
        </div>
      </Panel>
    ),
  },
];

export function Features() {
  return (
    <section id="features" className="scroll-mt-24 py-20">
      <Container>
        <SectionHeading kicker="Features" title={<>Feedback you can<br />actually measure</>} description="Every call is scored on the habits that make speakers sound confident." />
        <div className="mt-12 flex flex-col gap-12">
          {features.map(({ icon: Icon, tab, title, text, point, visual }) => (
            <div key={tab} className="flex flex-col gap-5">
              <div className="flex h-12 items-center gap-3 rounded-[10px] border bg-card px-5 text-[15px]">
                <Icon className="size-4 text-foreground/70" />
                {tab}
              </div>
              <div className="grid gap-5 md:grid-cols-[0.9fr_1fr]">
                <div className="flex flex-col justify-center rounded-[10px] border bg-card p-8 sm:p-10">
                  <h3 className="text-[30px] font-medium tracking-tight">{title}</h3>
                  <p className="mt-3 max-w-md text-[16px] leading-relaxed text-muted-foreground">{text}</p>
                  <p className="mt-6 flex items-center gap-2.5 text-[15px]"><DotMark />{point}</p>
                  <Link href="/sign-up" className={cn(buttonVariants({ size: "lg" }), "btn-brand mt-8 h-10 w-fit px-4 font-normal")}>Try it free</Link>
                </div>
                <Canvas>{visual}</Canvas>
              </div>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}

function tone(v: number) {
  return v >= 75 ? "bg-emerald-500" : v >= 60 ? "bg-amber-500" : "bg-[#eb5757]";
}

export function ReportPreview() {
  const scores = [
    { label: "Fluency", v: 72 }, { label: "Pace", v: 88 }, { label: "Pauses", v: 64 },
    { label: "Grammar", v: 79 }, { label: "Structure", v: 58 }, { label: "Confidence", v: 70 },
  ];
  return (
    <section className="py-20">
      <Container className="grid items-center gap-10 lg:grid-cols-2">
        <div className="flex flex-col gap-5">
          <Kicker>Your report</Kicker>
          <h2 className="title text-4xl text-balance sm:text-[44px]">Know exactly what to fix before the real thing</h2>
          <p className="max-w-lg text-lg text-muted-foreground">Each call ends with a report you can read in a minute: six skill scores, your sentences rewritten, and three things to practise next.</p>
          <ul className="mt-2 flex flex-col gap-3 text-[15px]">
            {["Scores you can track from call to call", "Your exact sentences, rewritten more clearly", "Three practice goals for next time", "Progress charts across every session"].map((t) => (
              <li key={t} className="flex items-center gap-3"><DotMark />{t}</li>
            ))}
          </ul>
        </div>
        <Canvas>
          <Panel>
            <div className="flex items-start justify-between border-b px-5 py-4">
              <div>
                <p className="text-[12px] text-muted-foreground">Job interview · 6 min 12 s</p>
                <p className="mt-1 font-heading text-2xl font-medium tracking-tight">Overall 72</p>
              </div>
              <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">+9 since last call</span>
            </div>
            <div className="flex flex-col gap-3 px-5 py-4">
              {scores.map((s) => (
                <div key={s.label} className="flex items-center gap-3 text-[13px]">
                  <span className="w-20 text-muted-foreground">{s.label}</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary"><span className={cn("block h-full rounded-full", tone(s.v))} style={{ width: `${s.v}%` }} /></span>
                  <span className="w-6 text-right font-mono text-[12px]">{s.v}</span>
                </div>
              ))}
            </div>
            <div className="border-t px-5 py-4">
              <p className="text-[13px] font-medium">Practise next</p>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-[13px] text-muted-foreground">
                <li>Finish each story with the result and a number.</li>
                <li>Replace “basically” with a short pause.</li>
                <li>Start answers within 2 seconds.</li>
              </ol>
            </div>
          </Panel>
        </Canvas>
      </Container>
    </section>
  );
}
