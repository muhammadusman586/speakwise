"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton, useUser } from "@clerk/nextjs";
import { Code2, Flame, History, LayoutDashboard, Mic, NotebookPen, Settings2 } from "lucide-react";
import { VoiceOrb } from "./voice-orb";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";

const nav = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/practice", label: "Practice", icon: Mic },
  { href: "/mentor", label: "Code mentor", icon: Code2 },
  { href: "/dashboard/history", label: "History", icon: History },
  { href: "/dashboard/notebook", label: "Notebook", icon: NotebookPen },
  { href: "/dashboard/settings", label: "Level & language", icon: Settings2 },
];

export function AppSidebar({ streak, sessionCount }: { streak: number; sessionCount: number }) {
  const pathname = usePathname();
  const { user } = useUser();

  return (
    <Sidebar collapsible="icon" variant="inset">
      <nav aria-label="Main" className="contents">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link href="/" />}>
              <VoiceOrb size={22} rings={false} className="shrink-0" />
              <span className="grid flex-1 text-left leading-tight">
                <span className="text-[14px] font-semibold tracking-[-0.01em]">Speakwise</span>
                <span className="text-[13px] text-[var(--text-3)]">AI voice coach</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-[13px] font-medium text-[var(--text-4)]">Coach</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {nav.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    isActive={pathname === item.href}
                    tooltip={item.label}
                    render={<Link href={item.href} aria-current={pathname === item.href ? "page" : undefined} />}
                    className="h-8 text-[13px] text-[var(--text-3)] hover:text-foreground data-active:bg-ink/[0.07] data-active:font-medium data-active:text-foreground data-active:shadow-[inset_0_1px_0_#ffffff0d]"
                  >
                    <item.icon />
                    <span>{item.label}</span>
                  </SidebarMenuButton>
                  {item.href === "/dashboard/history" && sessionCount > 0 && (
                    <SidebarMenuBadge>{sessionCount}<span className="sr-only"> calls</span></SidebarMenuBadge>
                  )}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <div className="relative overflow-hidden rounded-xl border border-ink/[0.07] bg-[radial-gradient(ellipse_at_0%_0%,#fc784026,transparent_60%),var(--surface-2)] p-3 shadow-[inset_0_1px_0_#ffffff0d] group-data-[collapsible=icon]:hidden">
          <div className="flex items-center gap-2 text-[13px] font-medium">
            <span className="flex size-6 items-center justify-center rounded-md bg-[#fc7840]/15 ring-1 ring-[#fc7840]/30">
              <Flame className="size-3.5 text-[#fc7840] drop-shadow-[0_0_6px_#fc7840]" />
            </span>
            {streak > 0 ? `${streak}-day streak` : "Start a streak"}
          </div>
          <p className="mt-2 text-[13px] leading-snug text-[var(--text-3)]">
            {streak > 0 ? "One short call a day keeps it going." : "Finish one call today to begin."}
          </p>
        </div>
        <div className="flex min-w-0 items-center gap-3 px-1 py-1 group-data-[collapsible=icon]:px-0">
          <UserButton />
          <div className="grid min-w-0 flex-1 leading-tight group-data-[collapsible=icon]:hidden">
            <span className="truncate text-[13px] font-medium">{user?.fullName || user?.username || "Your account"}</span>
            <span className="truncate text-[13px] text-[var(--text-4)]">{user?.primaryEmailAddress?.emailAddress}</span>
          </div>
        </div>
      </SidebarFooter>
      </nav>
      <SidebarRail />
    </Sidebar>
  );
}
