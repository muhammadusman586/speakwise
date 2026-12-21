import { ArrowRight, Code2, MessageSquareQuote, PenLine, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { Container } from "./frame";
import { SectionHeading } from "./section-heading";
import { FeatureTabs } from "./feature-tabs";
import { CountUp } from "./reveal";
import { Story } from "./story";

/** Order of a piece in a feature visual's entrance (see .step-in). */
const i = (n: number) => ({ "--i": n }) as React.CSSProperties;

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
    icon: MessageSquareQuote,
    tab: "Fluency and pace",
    title: "Every filler word, counted",
    text: "Every “um” and “basically”, your pace and your long pauses.",
    visual: (
      <Panel className="p-5">
        <p className="text-[12px] text-muted-foreground">Filler words this call</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {[["um", 4], ["basically", 3], ["like", 2], ["you know", 1]].map(([w, n], k) => (
            <span key={w} style={i(k)} className="step-in rounded-md border bg-background px-2.5 py-1 text-[13px]">“{w}” <span className="font-mono text-[11px] text-muted-foreground">×{n}</span></span>
          ))}
        </div>
        <p className="mt-6 text-[12px] text-muted-foreground">Speaking pace</p>
        <div className="relative mt-3 h-2 rounded-full bg-gradient-to-r from-amber-300/70 via-emerald-500/70 to-amber-300/70">
          <span style={i(5)} className="step-in absolute top-1/2 left-[62%] size-4 -translate-y-1/2 rounded-full border-[3px] border-card bg-foreground shadow" />
        </div>
        <div className="mt-2 flex justify-between font-mono text-[11px] text-muted-foreground"><span>slow</span><span className="text-foreground">148 wpm</span><span>fast</span></div>
      </Panel>
    ),
  },
  {
    icon: PenLine,
    tab: "Grammar and STAR",
    title: "Your own sentences, rewritten",
    text: "A clearer version of what you said, and a STAR check on every story.",
    visual: (
      <Panel className="p-5">
        <p style={i(0)} className="step-in text-[13.5px] text-muted-foreground line-through decoration-[#eb5757]/60">I am working here since two years.</p>
        <p style={i(2)} className="step-in mt-1.5 text-[13.5px]">I have been working here for two years.</p>
        <div className="mt-6 grid grid-cols-4 gap-2 text-center">
          {[["S", true], ["T", true], ["A", true], ["R", false]].map(([l, ok], k) => (
            <div key={l as string} style={i(3 + k)} className={cn("step-in rounded-md border py-2.5 font-mono text-[13px]", ok ? "border-emerald-600/30 bg-emerald-500/8 text-emerald-600 dark:text-emerald-400" : "border-amber-600/30 bg-amber-500/10 text-amber-600 dark:text-amber-300")}>
              {l as string}
            </div>
          ))}
        </div>
        <p style={i(8)} className="step-in mt-3 text-[12px] text-amber-600 dark:text-amber-300">Missing: finish with the result and a number.</p>
      </Panel>
    ),
  },
  {
    icon: Play,
    tab: "Call replay",
    title: "Hear the exact moment",
    text: "Tap a slip in your report and the recording jumps right to it.",
    visual: (
      <Panel className="p-5">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-full bg-foreground text-background"><Play className="size-4 fill-current" /></span>
          <div className="relative h-2 flex-1 rounded-full bg-secondary">
            <span className="grow-x absolute inset-y-0 left-0 w-[38%] rounded-full bg-emerald-500/70" />
            {[22, 38, 61, 80].map((x, k) => (
              <span key={x} style={{ ...i(2 + k), left: `${x}%` }} className={cn("step-in absolute top-1/2 size-2.5 -translate-y-1/2 rounded-full border-2 border-card", k % 2 ? "bg-amber-500" : "bg-[#eb5757]")} />
            ))}
          </div>
          <span className="font-mono text-[11px] text-muted-foreground">01:12</span>
        </div>
        <div style={i(7)} className="step-in mt-5 rounded-md border bg-background px-3 py-2.5 text-[13.5px]">
          “So, <span className="rounded bg-amber-500/15 px-1 text-amber-700 dark:text-amber-300">basically</span>, I led the move to the new billing system.”
        </div>
      </Panel>
    ),
  },
  {
    icon: Code2,
    tab: "Code mentor",
    title: "Solve coding problems out loud",
    text: "A voice mentor reads your code, runs the tests and gives hints, not answers.",
    visual: (
      <Panel className="overflow-hidden">
        <pre style={i(0)} className="step-in overflow-x-auto border-b bg-background px-4 py-3 font-mono text-[12px] leading-relaxed text-muted-foreground">{`function pairSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    if (seen.has(target - nums[i])) return [seen.get(target - nums[i]), i];
    seen.set(nums[i], i);
  }
}`}</pre>
        <div className="flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between text-[12.5px]">
            <span className="text-muted-foreground">Tests</span>
            <span style={i(3)} className="step-in font-mono text-lime-700 dark:text-lime-400">4 of 4 passed</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {["Hash map", "Stack", "Sliding window"].map((p, k) => (
              <span key={p} style={i(4 + k)} className={cn("step-in rounded-md border px-2.5 py-1 text-[12px]", k < 2 ? "border-lime-600/30 bg-lime-500/10 text-lime-700 dark:text-lime-400" : "bg-background text-muted-foreground")}>{p}</span>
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
        <SectionHeading kicker="Features" title="Feedback you can measure" />
        <FeatureTabs
          items={features.map(({ icon: Icon, visual, ...f }) => ({ ...f, icon: <Icon />, visual: <Canvas>{visual}</Canvas> }))}
        />
      </Container>
    </section>
  );
}

function tone(v: number) {
  return v >= 75 ? "bg-emerald-500" : v >= 60 ? "bg-amber-500" : "bg-[#eb5757]";
}

const fill = "rounded bg-amber-500/15 px-1 text-amber-700 ring-1 ring-amber-500/25 dark:text-amber-300";

const story = [
  {
    title: "Talk",
    text: "Pick an interview, client call or viva and speak out loud. The AI stays in character and asks follow-ups.",
    visual: (
      <Canvas>
        <Panel className="flex flex-col gap-2.5 p-4 text-[13.5px]">
          <div style={i(0)} className="step-in max-w-[85%] rounded-lg bg-secondary px-3 py-2">Tell me about a time you fixed a bug under pressure.</div>
          <div style={i(2)} className="step-in ml-auto max-w-[85%] rounded-lg bg-primary px-3 py-2 text-primary-foreground">
            So, <span className="rounded bg-amber-300/30 px-1">um</span>, <span className="rounded bg-amber-300/30 px-1">basically</span> our checkout went down on a Friday…
          </div>
          <div style={i(4)} className="step-in max-w-[85%] rounded-lg bg-secondary px-3 py-2">What did you do first?</div>
          <div style={i(5)} className="step-in flex items-center gap-2 pt-1 font-mono text-[11px] text-muted-foreground">
            <span className="size-1.5 animate-pulse rounded-full bg-primary" /> Sara is listening
          </div>
        </Panel>
      </Canvas>
    ),
  },
  {
    title: "Get scored",
    text: "A one-minute report: six scores, your fillers and pace, and the three things to fix.",
    visual: (
      <Canvas>
        <Panel>
          <div className="flex items-start justify-between border-b px-5 py-4">
            <div>
              <p className="text-[12px] text-muted-foreground">Job interview · 6 min</p>
              <p className="mt-1 font-heading text-2xl font-medium tracking-tight">Overall <CountUp from={40} to={72} /></p>
            </div>
            <div className="flex gap-1.5">
              {["um ×4", "basically ×3"].map((w, k) => (
                <span key={w} style={i(1 + k)} className={cn("step-in font-mono text-[11px]", fill)}>{w}</span>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-3 px-5 py-4">
            {[["Fluency", 72], ["Pace", 88], ["Pauses", 64], ["Grammar", 79], ["Structure", 58], ["Confidence", 70]].map(([label, v], k) => (
              <div key={label} className="flex items-center gap-3 text-[13px]">
                <span className="w-20 text-muted-foreground">{label}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                  <span className={cn("grow-x block h-full rounded-full", tone(v as number))} style={{ ...i(k), width: `${v}%` }} />
                </span>
                <span className="w-6 text-right font-mono text-[12px]">{v}</span>
              </div>
            ))}
          </div>
        </Panel>
      </Canvas>
    ),
  },
  {
    title: "Fix and retry",
    text: "Re-answer your weakest question straight away and watch the score move.",
    visual: (
      <Canvas>
        <div className="flex flex-col gap-4">
          <Panel className="p-4 text-[13px]">
            <p className="text-muted-foreground">Practise next</p>
            <p style={i(0)} className="step-in mt-1.5">Finish your story with the result and a number.</p>
          </Panel>
          <Panel className="flex items-center gap-4 p-5">
            <div className="flex-1 rounded-md border bg-background p-4">
              <p className="text-[12px] text-muted-foreground">First try</p>
              <p className="display mt-1 text-4xl">58</p>
            </div>
            <ArrowRight style={i(1)} className="step-in size-5 text-muted-foreground" />
            <div style={i(2)} className="step-in flex-1 rounded-md border border-emerald-600/30 bg-emerald-500/8 p-4">
              <p className="text-[12px] text-muted-foreground">Retry</p>
              <p className="display mt-1 text-4xl text-emerald-600 dark:text-emerald-400"><CountUp from={58} to={81} /></p>
            </div>
          </Panel>
        </div>
      </Canvas>
    ),
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-24 py-20">
      <Container>
        <SectionHeading kicker="How it works" title="Talk. Get scored. Fix it." />
        <Story steps={story} />
      </Container>
    </section>
  );
}
