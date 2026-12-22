import { Mic, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { Container } from "./frame";
import { SectionHeading } from "./section-heading";
import { CountUp } from "./reveal";
import { Story } from "./story";

/** Order of a piece in a feature visual's entrance (see .step-in). */
const i = (n: number) => ({ "--i": n }) as React.CSSProperties;

function Canvas({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex items-center justify-center overflow-hidden rounded-[10px] border bg-card p-4 sm:min-h-[340px] sm:p-8">
      <div className="bg-dots absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_85%)]" />
      <div className="relative w-full max-w-[420px]">{children}</div>
    </div>
  );
}

function Panel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("rounded-[10px] border bg-card shadow-[0_1px_1px_#0e15120a,0_10px_28px_-14px_#0e151229]", className)}>{children}</div>;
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
    text: "See your pace, pauses and every filler word, with one thing to fix first.",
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
    text: "See your own sentence rewritten, hear the moment you said it, then answer again.",
    visual: (
      <Canvas>
        <Panel className="p-5 text-[14px]">
          <p style={i(0)} className="step-in text-muted-foreground line-through decoration-[#eb5757]/60">I am working here since two years.</p>
          <p style={i(1)} className="step-in mt-1.5">I have been working here for two years.</p>
          <div className="mt-5 flex flex-col gap-2 border-t pt-4">
            {[["First answer", "0:42"], ["Your retry", "0:31"]].map(([label, time], k) => (
              <div key={label} style={i(2 + k)} className="step-in flex items-center gap-3 rounded-md border bg-background px-3 py-2.5">
                <span className="flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground"><Play className="size-3 fill-current" /></span>
                <span className="flex-1">{label}</span>
                <span className="font-mono text-[12px] text-muted-foreground">{time}</span>
              </div>
            ))}
          </div>
          <p style={i(4)} className="step-in mt-4 flex items-center gap-2 text-[13px] text-muted-foreground"><Mic className="size-3.5" /> Answer again</p>
        </Panel>
      </Canvas>
    ),
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-24 py-10 sm:py-20">
      <Container>
        <SectionHeading kicker="How it works" title="Talk. Get scored. Fix it." />
        <Story steps={story} />
      </Container>
    </section>
  );
}
