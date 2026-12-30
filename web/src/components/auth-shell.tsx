import Link from "next/link";
import { TimeZoneSync } from "@/components/app/time-zone-sync";
import { Logo } from "@/components/landing/logo";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main id="main" tabIndex={-1} className="relative flex min-h-screen flex-col items-center justify-center gap-8 px-4 py-12">
      <TimeZoneSync />
      <div className="bg-dots absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]" />
      <Logo />
      {children}
      <Link href="/privacy" className="text-[13px] text-muted-foreground hover:text-foreground">Privacy</Link>
    </main>
  );
}
