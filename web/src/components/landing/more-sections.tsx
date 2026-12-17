import Link from "next/link";
import { Check } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { SectionHeading } from "./section-heading";
import { Container, DotMark, Kicker } from "./frame";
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
  {
    id: "tech", label: "Technical interview", role: "Senior engineer",
    blurb: "Solve a coding problem in a live editor while you explain your thinking. The interviewer reads your code and runs the tests, but never hands you the answer.",
    lines: [
      ["AI", "Before you code, how would you approach it?"],
      ["You", "I'll push each opening bracket onto a stack and check it on close."],
      ["AI", "Good. Your tests fail on \"([)]\". Look at line 5. What happens there?"],
    ],
    skills: ["Thinking out loud", "Problem solving", "Complexity"],
  },
];

export function Scenarios() {
  return (
    <section id="scenarios" className="scroll-mt-24 py-20">
      <Container>
        <SectionHeading kicker="Scenarios" title={<>An AI partner for every<br />high-stakes conversation</>} description="Each scenario has its own character, questions and scoring focus." />
        <Tabs defaultValue="interview" className="mt-10">
          <TabsList className="h-auto! w-fit gap-1 rounded-[10px] border bg-card p-1">
            {scenarios.map((s) => (
              <TabsTrigger key={s.id} value={s.id} className="h-9 rounded-md px-4 text-[14px] font-normal data-active:bg-accent! data-active:text-accent-foreground! data-active:shadow-none!">
                {s.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {scenarios.map((s) => (
            <TabsContent key={s.id} value={s.id} className="mt-5">
              <div className="grid gap-5 md:grid-cols-[0.9fr_1fr]">
                <div className="flex flex-col gap-5 rounded-[10px] border bg-card p-8 sm:p-10">
                  <p className="font-mono text-[12px] text-primary">AI plays: {s.role}</p>
                  <p className="font-heading text-[26px] leading-snug font-medium tracking-tight">{s.blurb}</p>
                  <div className="mt-auto flex flex-wrap gap-2">
                    {s.skills.map((k) => <span key={k} className="rounded-md border bg-background px-2.5 py-1 text-[13px]">{k}</span>)}
                  </div>
                </div>
                <div className="relative flex items-center justify-center overflow-hidden rounded-[10px] border bg-card p-8">
                  <div className="bg-dots absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_85%)]" />
                  <div className="relative flex w-full max-w-[420px] flex-col gap-2.5 rounded-[10px] border bg-card p-4 text-[13.5px] shadow-[0_10px_28px_-14px_#0e151229]">
                    {s.lines.map(([who, text], i) => (
                      <div key={i} className={cn("max-w-[85%] rounded-lg px-3 py-2", who === "AI" ? "bg-secondary" : "ml-auto bg-primary text-primary-foreground")}>{text}</div>
                    ))}
                  </div>
                </div>
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </Container>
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
    <section className="py-20">
      <Container>
        <SectionHeading kicker="From learners" title="People who stopped dreading the call" />
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {testimonials.map((t) => (
            <figure key={t.name} className="flex flex-col rounded-[10px] border bg-card p-7">
              <blockquote className="font-heading text-[20px] leading-snug font-medium tracking-tight">“{t.text}”</blockquote>
              <figcaption className="mt-auto flex items-center gap-3 pt-8">
                <span className="flex size-8 items-center justify-center rounded-full bg-accent font-mono text-[11px] text-accent-foreground">{t.initials}</span>
                <span className="text-[13.5px]"><span className="block">{t.name}</span><span className="text-muted-foreground">{t.role}</span></span>
              </figcaption>
            </figure>
          ))}
        </div>
      </Container>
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
    <section id="pricing" className="scroll-mt-24 py-20">
      <Container>
        <SectionHeading kicker="Pricing" title="Simple pricing, start for free" description="No card needed for the free plan." />
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {plans.map((p) => (
            <div key={p.name} className={cn("flex flex-col rounded-[10px] border bg-card p-7", p.popular && "border-primary/50 ring-1 ring-primary/30")}>
              <div className="flex items-center justify-between">
                <p className="text-[15px] font-medium">{p.name}</p>
                {p.popular && <span className="rounded-md bg-accent px-2 py-0.5 font-mono text-[11px] text-accent-foreground">Most popular</span>}
              </div>
              <p className="mt-1 text-[14px] text-muted-foreground">{p.desc}</p>
              <p className="display mt-8 text-[44px]">{p.price}</p>
              <p className="text-[13px] text-muted-foreground">{p.period}</p>
              <ul className="mt-7 flex flex-col gap-3 border-t pt-6 text-[14px]">
                {p.features.map((f) => <li key={f} className="flex items-center gap-2.5"><Check className="size-4 text-primary" />{f}</li>)}
              </ul>
              <Link href="/sign-up" className={cn(buttonVariants({ variant: p.popular ? "default" : "outline", size: "lg" }), "mt-8 h-10 w-full font-normal", p.popular ? "btn-brand" : "btn-quiet border-0")}>{p.cta}</Link>
            </div>
          ))}
        </div>
      </Container>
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
    <section id="faq" className="scroll-mt-24 py-20">
      <Container className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="flex flex-col gap-4">
          <Kicker>FAQ</Kicker>
          <h2 className="title text-4xl sm:text-[44px]">Questions</h2>
        </div>
        <Accordion className="rounded-[10px] border bg-card px-6">
          {faqs.map(([q, a], i) => (
            <AccordionItem key={q} value={`q${i}`}>
              <AccordionTrigger className="py-5 text-[16px] font-normal hover:no-underline">{q}</AccordionTrigger>
              <AccordionContent className="pb-5 text-[15px] text-muted-foreground">{a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Container>
    </section>
  );
}

export function Cta() {
  return (
    <section id="cta" className="scroll-mt-24 py-20">
      <Container>
        <div className="relative overflow-hidden rounded-[10px] border bg-card px-8 py-16 sm:px-14">
          <div className="bg-dots absolute inset-y-0 right-0 w-1/2 [mask-image:linear-gradient(to_left,black,transparent)]" />
          <div className="relative flex max-w-2xl flex-col gap-6">
            <Kicker>Start today</Kicker>
            <h2 className="title text-4xl text-balance sm:text-[48px]">Your next interview is a conversation. Practise it first.</h2>
            <p className="text-lg text-muted-foreground">Five minutes and a microphone is all it takes to get your first report.</p>
            <div className="flex flex-wrap gap-3">
              <Link href="/sign-up" className={cn(buttonVariants({ size: "lg" }), "btn-brand h-11 px-5 text-[15px] font-normal")}>Start a practice call</Link>
              <Link href="#pricing" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "btn-quiet h-11 border-0 px-5 text-[15px] font-normal")}>See pricing</Link>
            </div>
          </div>
        </div>
      </Container>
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
    <footer className="pb-8">
      <Container>
        <div className="grid gap-10 rounded-[10px] border bg-card p-8 sm:p-10 md:grid-cols-[2fr_1fr_1fr_1fr]">
          <div className="flex flex-col gap-4">
            <Logo />
            <p className="max-w-xs text-[14px] text-muted-foreground">An AI voice coach that helps students and professionals speak with confidence in interviews and at work.</p>
          </div>
          {Object.entries(cols).map(([h, items]) => (
            <div key={h}>
              <p className="flex items-center gap-2 text-[13px] text-muted-foreground"><DotMark className="size-2.5" />{h}</p>
              <ul className="mt-4 flex flex-col gap-2.5 text-[14px]">
                {items.map((i) => <li key={i}><Link href="#" className="text-foreground/80 hover:text-foreground">{i}</Link></li>)}
              </ul>
            </div>
          ))}
        </div>
        <p className="px-2 pt-6 text-[13px] text-muted-foreground">© 2026 Speakwise. All rights reserved.</p>
      </Container>
    </footer>
  );
}
