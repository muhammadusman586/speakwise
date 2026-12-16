"use client";

import Link from "next/link";
import { ArrowRight, Menu } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Logo } from "./logo";
import { AuthButtons } from "./auth-buttons";
import { Container } from "./frame";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const links = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#scenarios", label: "Scenarios" },
  { href: "#pricing", label: "Pricing" },
  { href: "#faq", label: "FAQ" },
];

export function Announcement() {
  return (
    <div className="border-b border-ink/[0.06] bg-deep">
      <Container className="flex h-10 items-center justify-between text-[13px]">
        <p className="truncate">
          <span className="font-medium text-foreground">Three free practice calls every month</span>
          <span className="ml-3 hidden text-[var(--text-3)] sm:inline">Interviews, client calls and vivas.</span>
        </p>
        <Link href="/sign-up" className="flex shrink-0 items-center gap-1.5 font-medium text-foreground/90 hover:text-foreground">
          Start free <ArrowRight className="size-3.5" />
        </Link>
      </Container>
    </div>
  );
}

export function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-ink/[0.06] bg-background/70 backdrop-blur-xl">
      <Container className="flex h-16 items-center justify-between">
        <Logo />
        <nav className="hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-md px-3 py-1.5 text-[13.5px] text-[var(--text-3)] transition-colors hover:text-foreground">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          <ThemeToggle />
          <AuthButtons />
        </div>
        <Sheet>
          <SheetTrigger className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "md:hidden")} aria-label="Open menu">
            <Menu />
          </SheetTrigger>
          <SheetContent side="right" className="p-6">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <Logo />
            <nav className="mt-6 flex flex-col gap-1">
              {links.map((l) => (
                <Link key={l.href} href={l.href} className="rounded-md px-2 py-2 text-base hover:bg-muted">
                  {l.label}
                </Link>
              ))}
            </nav>
            <div className="mt-auto flex flex-col gap-2">
              <ThemeToggle className="self-start" />
              <AuthButtons stacked />
            </div>
          </SheetContent>
        </Sheet>
      </Container>
    </header>
  );
}
