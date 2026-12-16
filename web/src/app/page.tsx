import { Announcement, Navbar } from "@/components/landing/navbar";
import { Hero } from "@/components/landing/hero";
import { Divider, PageFrame } from "@/components/landing/frame";
import { Features, HowItWorks, ReportPreview } from "@/components/landing/sections";
import { Cta, Faq, Footer, Pricing, Scenarios, Testimonials } from "@/components/landing/more-sections";

export default function Home() {
  return (
    <PageFrame>
      <Announcement />
      <Navbar />
      <main className="flex-1">
        <Hero />
        <Divider />
        <HowItWorks />
        <Divider />
        <Features />
        <Divider />
        <ReportPreview />
        <Divider />
        <Scenarios />
        <Divider />
        <Testimonials />
        <Divider />
        <Pricing />
        <Divider />
        <Faq />
        <Cta />
      </main>
      <Footer />
    </PageFrame>
  );
}
