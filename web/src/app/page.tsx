import { Navbar } from "@/components/landing/navbar";
import { Hero } from "@/components/landing/hero";
import { Divider, PageFrame } from "@/components/landing/frame";
import { HowItWorks } from "@/components/landing/sections";
import { Cta, Faq, Footer, Scenarios } from "@/components/landing/more-sections";
import { CursorGlow } from "@/components/landing/cursor-glow";

export default function Home() {
  return (
    <PageFrame>
      <CursorGlow />
      <Navbar />
      <main id="main" tabIndex={-1} className="flex-1">
        <Hero />
        <Divider />
        <HowItWorks />
        <Divider />
        <Scenarios />
        <Divider />
        <Faq />
        <Cta />
      </main>
      <Footer />
    </PageFrame>
  );
}
