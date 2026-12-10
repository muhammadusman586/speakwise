import {
  AudioLines, BarChart3, Briefcase, CheckCircle2, Clock, GraduationCap, Hourglass, Languages,
  ListChecks, MessageSquareQuote, Mic, PenLine, Presentation, RotateCcw, TrendingUp, Users, Video,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { SectionHeading } from "./section-heading";

export function ScenarioStrip() {
  const items = [
    { icon: Briefcase, label: "Job interviews" },
    { icon: Users, label: "Client calls" },
    { icon: GraduationCap, label: "University vivas" },
    { icon: Presentation, label: "Presentations" },
    { icon: Video, label: "Stand-ups" },
    { icon: Languages, label: "IELTS speaking" },
  ];
  return (
    <section className="border-y bg-muted/30">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <p className="text-center text-sm text-muted-foreground">Practise the conversations that matter</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-10 gap-y-4">
          {items.map(({ icon: Icon, label }) => (
            <div key={label} className="flex items-center gap-2 text-muted-foreground">
              <Icon className="size-5" />
              <span className="font-medium">{label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function HowItWorks() {
  const steps = [
    { icon: ListChecks, title: "Pick a scenario", text: "Choose a job interview, client call or viva, and the role you want to practise for." },
    { icon: Mic, title: "Talk out loud", text: "Have a real voice conversation. The AI stays in character, asks follow-ups and lets you interrupt." },
    { icon: BarChart3, title: "Get your report", text: "See your pace, filler words, pauses, grammar fixes and the three things to practise next." },
  ];
  return (
    <section id="how-it-works" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-24 sm:px-6 lg:px-8">
      <SectionHeading kicker="How it works" title="From nervous to ready in three steps" description="No scripts and no typing. Just speak, the way you will on the real day." />
      <div className="mt-14 grid gap-6 md:grid-cols-3">
        {steps.map(({ icon: Icon, title, text }, i) => (
          <Card key={title} className="relative overflow-hidden">
            <span className="absolute top-4 right-5 text-6xl font-bold text-muted/80">0{i + 1}</span>
            <CardHeader>
              <span className="mb-2 flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Icon className="size-5" />
              </span>
              <CardTitle className="text-lg">{title}</CardTitle>
              <CardDescription className="text-base">{text}</CardDescription>
            </CardHeader>
          </Card>
        ))}
      </div>
    </section>
  );
}

export function Features() {
  return (
    <section id="features" className="scroll-mt-20 bg-muted/30 py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading kicker="Features" title="Feedback you can actually measure" description="Every call is scored on the habits that make speakers sound confident." />
        <div className="mt-14 grid gap-4 md:grid-cols-6">
          <Card className="md:col-span-4">
            <CardHeader>
              <Badge variant="secondary" className="mb-2 w-fit gap-1"><AudioLines /> Real-time voice</Badge>
              <CardTitle className="text-xl">A live call, not a chatbot</CardTitle>
              <CardDescription className="text-base">The AI speaks and listens in real time, reacts to what you say and pushes back like a real interviewer.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col gap-2 rounded-xl border bg-background p-4 text-sm">
                <div className="max-w-[80%] rounded-2xl rounded-tl-sm bg-muted px-4 py-2">Why do you want to leave your current job?</div>
                <div className="ml-auto max-w-[80%] rounded-2xl rounded-tr-sm bg-primary px-4 py-2 text-primary-foreground">I want to work on bigger products and grow as a lead.</div>
                <div className="max-w-[80%] rounded-2xl rounded-tl-sm bg-muted px-4 py-2">Interesting. What have you led so far?</div>
              </div>
            </CardContent>
          </Card>
          <Card className="md:col-span-2">
            <CardHeader>
              <Badge variant="secondary" className="mb-2 w-fit gap-1"><MessageSquareQuote /> Fluency</Badge>
              <CardTitle className="text-xl">Filler words</CardTitle>
              <CardDescription className="text-base">Every “um”, “like” and “basically”, counted per minute.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {[["um", 4], ["basically", 3], ["like", 2], ["you know", 1]].map(([w, n]) => (
                <span key={w} className="rounded-full border px-3 py-1 text-sm">“{w}” <span className="text-muted-foreground">×{n}</span></span>
              ))}
            </CardContent>
          </Card>
          <Card className="md:col-span-2">
            <CardHeader>
              <Badge variant="secondary" className="mb-2 w-fit gap-1"><Clock /> Pace</Badge>
              <CardTitle className="text-xl">Speaking speed</CardTitle>
              <CardDescription className="text-base">Words per minute, with a target range of 120–160.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="relative h-3 rounded-full bg-gradient-to-r from-amber-300 via-emerald-400 to-amber-300">
                <span className="absolute top-1/2 left-[62%] size-5 -translate-y-1/2 rounded-full border-4 border-background bg-foreground shadow" />
              </div>
              <div className="mt-2 flex justify-between text-xs text-muted-foreground"><span>Too slow</span><span>148 wpm</span><span>Too fast</span></div>
            </CardContent>
          </Card>
          <Card className="md:col-span-2">
            <CardHeader>
              <Badge variant="secondary" className="mb-2 w-fit gap-1"><Hourglass /> Pauses</Badge>
              <CardTitle className="text-xl">Long silences</CardTitle>
              <CardDescription className="text-base">Spots pauses over 2 seconds and slow starts before answers.</CardDescription>
            </CardHeader>
          </Card>
          <Card className="md:col-span-2">
            <CardHeader>
              <Badge variant="secondary" className="mb-2 w-fit gap-1"><PenLine /> Grammar</Badge>
              <CardTitle className="text-xl">Better sentences</CardTitle>
              <CardDescription className="text-base">
                <span className="line-through">I am working here since two years.</span><br />
                <span className="text-foreground">I have been working here for two years.</span>
              </CardDescription>
            </CardHeader>
          </Card>
          <Card className="md:col-span-3">
            <CardHeader>
              <Badge variant="secondary" className="mb-2 w-fit gap-1"><ListChecks /> Structure</Badge>
              <CardTitle className="text-xl">Did you answer the question?</CardTitle>
              <CardDescription className="text-base">Interview answers are checked against STAR: situation, task, action, result.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-4 gap-2 text-center text-sm">
              {[["S", true], ["T", true], ["A", true], ["R", false]].map(([l, ok]) => (
                <div key={l as string} className={`rounded-lg border py-3 font-semibold ${ok ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700" : "border-amber-500/40 bg-amber-500/10 text-amber-700"}`}>
                  {l as string}
                </div>
              ))}
            </CardContent>
          </Card>
          <Card className="md:col-span-3">
            <CardHeader>
              <Badge variant="secondary" className="mb-2 w-fit gap-1"><RotateCcw /> Retry</Badge>
              <CardTitle className="text-xl">Re-answer your weakest question</CardTitle>
              <CardDescription className="text-base">Try again straight after the report and watch the numbers move.</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center gap-4 text-sm">
              <div className="flex-1 rounded-lg border p-3"><p className="text-muted-foreground">First try</p><p className="text-2xl font-semibold">58</p></div>
              <TrendingUp className="size-6 text-emerald-600" />
              <div className="flex-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3"><p className="text-muted-foreground">Retry</p><p className="text-2xl font-semibold text-emerald-700">81</p></div>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}

export function ReportPreview() {
  const scores = [
    { label: "Fluency", v: 72 }, { label: "Pace", v: 88 }, { label: "Pauses", v: 64 },
    { label: "Grammar", v: 79 }, { label: "Structure", v: 58 }, { label: "Confidence", v: 70 },
  ];
  return (
    <section className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-24 sm:px-6 lg:grid-cols-2 lg:px-8">
      <div className="flex flex-col gap-6">
        <Badge variant="outline" className="h-6 w-fit rounded-full px-3">Your report</Badge>
        <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Know exactly what to fix before the real thing</h2>
        <p className="text-lg text-muted-foreground">Each call ends with a report you can read in a minute. Scores for six speaking skills, your own sentences rewritten, and three focused things to practise next.</p>
        <ul className="flex flex-col gap-3">
          {["Scores you can track from call to call", "Your exact sentences, rewritten more clearly", "Three practice goals for next time", "Progress charts across every session"].map((t) => (
            <li key={t} className="flex items-center gap-3"><CheckCircle2 className="size-5 text-primary" />{t}</li>
          ))}
        </ul>
      </div>
      <Card className="shadow-xl shadow-primary/5">
        <CardHeader>
          <div className="flex items-start justify-between">
            <div>
              <CardDescription>Job interview · 6 min 12 s</CardDescription>
              <CardTitle className="mt-1 text-2xl">Overall score 72</CardTitle>
            </div>
            <Badge className="bg-emerald-500/15 text-emerald-700">+9 since last call</Badge>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {scores.map((s) => (
            <div key={s.label} className="flex items-center gap-4">
              <span className="w-24 text-sm text-muted-foreground">{s.label}</span>
              <Progress value={s.v} className="flex-1" />
              <span className="w-8 text-right text-sm font-medium">{s.v}</span>
            </div>
          ))}
          <div className="mt-2 rounded-xl border bg-muted/40 p-4">
            <p className="text-sm font-medium">Practise next</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
              <li>Finish each story with the result and a number.</li>
              <li>Replace “basically” with a short pause.</li>
              <li>Start answers within 2 seconds.</li>
            </ol>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
