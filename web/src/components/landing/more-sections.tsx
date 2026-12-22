import Link from "next/link";
import { links } from "./links";
import { buttonVariants } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { SectionHeading } from "./section-heading";
import { Container, Kicker } from "./frame";
import { Logo } from "./logo";
import { ScenarioCards } from "./scenario-cards";
import { cn } from "@/lib/utils";

export function Scenarios() {
  return (
    <section id="scenarios" className="scroll-mt-24 py-10 sm:py-20">
      <Container>
        <SectionHeading kicker="Scenarios" title="Practise the call you're dreading" />
        <ScenarioCards />
      </Container>
    </section>
  );
}

const faqs = [
  ["Is this a chatbot?", "No. It is a live voice call: you speak and the AI replies out loud in real time."],
  ["Do I need a good accent?", "No. It scores clarity, pace, fillers, pauses, grammar and structure, not how native you sound."],
  ["What do I need?", "A microphone and a browser. Nothing to install."],
  ["Is my voice recorded?", "Yes, for replay. Delete a call from History or its report to remove the audio, transcript and report."],
];

export function Faq() {
  return (
    <section id="faq" className="scroll-mt-24 py-10 sm:py-20">
      <Container className="grid gap-6 sm:gap-10 lg:grid-cols-[0.8fr_1.2fr]">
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
    <section id="cta" className="scroll-mt-24 py-10 sm:py-20">
      <Container>
        <div className="relative overflow-hidden rounded-[10px] border bg-card px-6 py-10 sm:px-14 sm:py-16">
          <div className="bg-dots absolute inset-y-0 right-0 w-1/2 [mask-image:linear-gradient(to_left,black,transparent)]" />
          <div className="relative flex max-w-2xl flex-col gap-6">
            <Kicker>Start today</Kicker>
            <h2 className="title text-4xl text-balance sm:text-[48px]">Practise it before it counts.</h2>
            <div className="flex flex-wrap gap-3">
              <Link href="/sign-up" className={cn(buttonVariants({ size: "lg" }), "btn-brand h-11 px-5 text-[15px] font-normal")}>Start a practice call</Link>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="pb-8">
      <Container>
        <div className="flex flex-col justify-between gap-6 rounded-[10px] border bg-card p-6 sm:p-10 md:flex-row">
          <div className="flex flex-col gap-4">
            <Logo />
            <p className="max-w-xs text-[14px] text-muted-foreground">An AI voice coach that helps students and professionals speak with confidence in interviews and at work.</p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap items-start gap-x-6 gap-y-3 text-[14px]">
            {links.map(({ href, label }) => (
              <Link key={href} href={href} className="text-foreground/80 hover:text-foreground">{label}</Link>
            ))}
            <Link href="/privacy" className="text-foreground/80 hover:text-foreground">Privacy</Link>
          </nav>
        </div>
        <p className="px-2 pt-6 text-[13px] text-muted-foreground">© 2026 Speakwise. All rights reserved.</p>
      </Container>
    </footer>
  );
}
