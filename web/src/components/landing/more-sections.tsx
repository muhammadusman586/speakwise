import Link from "next/link";
import { ArrowRight, Check, Quote } from "lucide-react";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Separator } from "@/components/ui/separator";
import { SectionHeading } from "./section-heading";
import { Logo } from "./logo";
import { cn } from "@/lib/utils";

const scenarios = [
  {
    id: "interview", label: "Job interview", role: "Hiring manager",
    blurb: "Behavioural and technical questions for your target role, with follow-ups when your answer is vague.",
    lines: [
      ["AI", "Walk me through a project you're proud of."],
      ["You", "I built a dashboard that cut report time from two days to one hour."],
      ["AI", "Nice. What was the hardest decision you made on it?"],
    ],
    skills: ["STAR structure", "Confidence", "Filler words"],
  },
  {
    id: "client", label: "Client call", role: "International client",
    blurb: "Scope changes, missed deadlines and pricing questions from a client who expects clear answers.",
    lines: [
      ["AI", "The release slipped again. Can you explain what happened?"],
      ["You", "Yes. We found a payment bug late, so we held the release to fix it."],
      ["AI", "Okay. When can I realistically expect it?"],
    ],
    skills: ["Clarity", "Pace", "Polite pushback"],
  },
  {
    id: "viva", label: "Viva / presentation", role: "Examiner",
    blurb: "Questions about your thesis or project, including the tricky ones you hope nobody asks.",
    lines: [
      ["AI", "Why did you choose this dataset over a larger one?"],
      ["You", "It had cleaner labels, and our main goal was accuracy, not scale."],
      ["AI", "Would your results hold on noisier data?"],
    ],
    skills: ["Answer structure", "Pauses", "Grammar"],
  },
];

export function Scenarios() {
  return (
    <section id="scenarios" className="scroll-mt-20 bg-muted/30 py-24">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <SectionHeading kicker="Scenarios" title="An AI partner for every high-stakes conversation" description="Each scenario has its own character, questions and scoring focus." />
        <Tabs defaultValue="interview" className="mt-12 items-center">
          <TabsList className="h-10!">
            {scenarios.map((s) => <TabsTrigger key={s.id} value={s.id} className="px-4">{s.label}</TabsTrigger>)}
          </TabsList>
          {scenarios.map((s) => (
            <TabsContent key={s.id} value={s.id} className="mt-6 w-full">
              <Card>
                <CardContent className="grid gap-8 md:grid-cols-2">
                  <div className="flex flex-col gap-4">
                    <Badge variant="secondary" className="w-fit">AI plays: {s.role}</Badge>
                    <p className="text-lg">{s.blurb}</p>
                    <div>
                      <p className="mb-2 text-sm text-muted-foreground">Scored on</p>
                      <div className="flex flex-wrap gap-2">{s.skills.map((k) => <Badge key={k} variant="outline">{k}</Badge>)}</div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 rounded-xl border bg-background p-4 text-sm">
                    {s.lines.map(([who, text], i) => (
                      <div key={i} className={cn("max-w-[85%] rounded-2xl px-4 py-2", who === "AI" ? "rounded-tl-sm bg-muted" : "ml-auto rounded-tr-sm bg-primary text-primary-foreground")}>{text}</div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </section>
  );
}

const testimonials = [
  { name: "Ayesha K.", role: "Final-year CS student", initials: "AK", text: "I used to freeze in interviews. After a week of practice calls my filler words went from 14 to 3 per call." },
  { name: "Hamza R.", role: "Freelance developer", initials: "HR", text: "The client-call scenario is scary in a good way. I now explain delays without over-apologising." },
  { name: "Fatima S.", role: "MS applicant", initials: "FS", text: "Practising my viva out loud showed me I paused for 4 seconds before every answer. Fixed it in three sessions." },
];

export function Testimonials() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
      <SectionHeading kicker="Wall of love" title="Learners who stopped dreading the call" />
      <div className="mt-14 grid gap-6 md:grid-cols-3">
        {testimonials.map((t) => (
          <Card key={t.name}>
            <CardContent className="flex flex-col gap-4">
              <Quote className="size-6 text-primary" />
              <p className="text-base">{t.text}</p>
            </CardContent>
            <CardFooter className="mt-auto gap-3">
              <Avatar><AvatarFallback className="bg-primary/10 text-primary">{t.initials}</AvatarFallback></Avatar>
              <div><p className="text-sm font-medium">{t.name}</p><p className="text-xs text-muted-foreground">{t.role}</p></div>
            </CardFooter>
          </Card>
        ))}
      </div>
    </section>
  );
}

const plans = [
  { name: "Free", price: "Rs 0", period: "forever", desc: "Try it out and see your first report.", cta: "Start free",
    features: ["3 practice calls a month", "Up to 5 minutes per call", "Full feedback report", "Job interview scenario"] },
  { name: "Pro", price: "Rs 1,499", period: "per month", desc: "For anyone preparing for a real interview or viva.", cta: "Go Pro", popular: true,
    features: ["Unlimited practice calls", "Up to 20 minutes per call", "All scenarios", "Retry weakest answer", "Progress charts"] },
  { name: "Campus", price: "Custom", period: "per institution", desc: "For universities and bootcamps.", cta: "Contact us",
    features: ["Everything in Pro", "Student dashboards", "Custom scenarios", "Bulk seats"] },
];

export function Pricing() {
  return (
    <section id="pricing" className="scroll-mt-20 bg-muted/30 py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading kicker="Pricing" title="Simple pricing, start for free" description="No card needed for the free plan." />
        <div className="mx-auto mt-14 grid max-w-5xl gap-6 md:grid-cols-3">
          {plans.map((p) => (
            <Card key={p.name} className={cn("relative overflow-visible", p.popular && "ring-2 ring-primary shadow-xl shadow-primary/10")}>
              <CardHeader>
                <CardTitle className="flex items-center justify-between text-lg">{p.name}{p.popular && <Badge>Most popular</Badge>}</CardTitle>
                <CardDescription>{p.desc}</CardDescription>
                <p className="mt-4 text-4xl font-semibold tracking-tight">{p.price} <span className="text-sm font-normal text-muted-foreground">{p.period}</span></p>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {p.features.map((f) => <div key={f} className="flex items-center gap-2 text-sm"><Check className="size-4 text-primary" />{f}</div>)}
              </CardContent>
              <CardFooter className="mt-auto">
                <Link href="/sign-up" className={cn(buttonVariants({ variant: p.popular ? "default" : "outline", size: "lg" }), "w-full")}>{p.cta}</Link>
              </CardFooter>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

const faqs = [
  ["Is this a chatbot?", "No. It is a live voice call. You speak, the AI listens and replies out loud in real time, the way a real interviewer or client would."],
  ["Do I need a good accent to use it?", "No. Speakwise focuses on clarity, pace, fillers, pauses, grammar and structure, which are things you can improve quickly. It is not about sounding native."],
  ["What do I need to start?", "A laptop or phone with a microphone and a quiet room. It runs in your browser, with nothing to install."],
  ["Is my voice recorded?", "Your call is transcribed to build your report. You can delete any session and its transcript at any time."],
  ["Can I practise for a specific job?", "Yes. Pick the role and level, and the interviewer will ask questions that fit it."],
];

export function Faq() {
  return (
    <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 py-24 sm:px-6 lg:px-8">
      <SectionHeading kicker="FAQ" title="Questions, answered" />
      <Accordion className="mt-12 rounded-2xl border bg-card px-6">
        {faqs.map(([q, a], i) => (
          <AccordionItem key={q} value={`q${i}`}>
            <AccordionTrigger className="py-5 text-base hover:no-underline">{q}</AccordionTrigger>
            <AccordionContent className="pb-5 text-base text-muted-foreground">{a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}

export function Cta() {
  return (
    <section id="cta" className="mx-auto max-w-7xl scroll-mt-20 px-4 pb-24 sm:px-6 lg:px-8">
      <div className="relative overflow-hidden rounded-3xl bg-primary px-6 py-16 text-center text-primary-foreground sm:px-16">
        <div className="bg-grid absolute inset-0 opacity-20 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
        <div className="relative flex flex-col items-center gap-6">
          <h2 className="max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Your next interview is a conversation. Practise it today.</h2>
          <p className="max-w-xl text-lg text-primary-foreground/80">Five minutes and a microphone is all it takes to get your first report.</p>
          <Link href="/sign-up" className={cn(buttonVariants({ variant: "secondary", size: "lg" }), "h-11 px-6 text-base")}>
            Start a free practice call <ArrowRight data-icon="inline-end" />
          </Link>
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  const cols = {
    Product: ["Features", "Scenarios", "Pricing", "FAQ"],
    Company: ["About", "Blog", "Careers", "Contact"],
    Legal: ["Privacy", "Terms"],
  };
  return (
    <footer className="border-t">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[2fr_1fr_1fr_1fr] lg:px-8">
        <div className="flex flex-col gap-4">
          <Logo />
          <p className="max-w-xs text-sm text-muted-foreground">An AI voice coach that helps students and professionals speak English with confidence.</p>
        </div>
        {Object.entries(cols).map(([h, items]) => (
          <div key={h}>
            <p className="text-sm font-medium">{h}</p>
            <ul className="mt-4 flex flex-col gap-2 text-sm text-muted-foreground">
              {items.map((i) => <li key={i}><Link href="#" className="hover:text-foreground">{i}</Link></li>)}
            </ul>
          </div>
        ))}
      </div>
      <Separator />
      <p className="mx-auto max-w-7xl px-4 py-6 text-sm text-muted-foreground sm:px-6 lg:px-8">© 2026 Speakwise. All rights reserved.</p>
    </footer>
  );
}
