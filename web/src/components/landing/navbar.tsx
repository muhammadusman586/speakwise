"use client";

import Link from "next/link";
import { Menu } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Logo } from "./logo";
import { AuthButtons } from "./auth-buttons";
import { Container } from "./frame";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";
import { links } from "./links";

export function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-ink/[0.06] bg-background/70 backdrop-blur-xl">
      <Container className="flex h-16 items-center justify-between">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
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
            <nav aria-label="Main" className="mt-6 flex flex-col gap-1">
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
