import { Navbar } from "@/components/landing/navbar";
import { Hero } from "@/components/landing/hero";
import { Features, HowItWorks, ReportPreview, ScenarioStrip } from "@/components/landing/sections";
import { Cta, Faq, Footer, Pricing, Scenarios, Testimonials } from "@/components/landing/more-sections";

export default function Home() {
  return (
    <>
      <Navbar />
      <main className="flex-1">
        <Hero />
        <ScenarioStrip />
        <HowItWorks />
        <Features />
        <ReportPreview />
        <Scenarios />
        <Testimonials />
        <Pricing />
        <Faq />
        <Cta />
      </main>
      <Footer />
    </>
  );
}
