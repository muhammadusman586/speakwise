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
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: React.ElementType; tile?: string };

const groups: { label?: string; items: NavItem[] }[] = [
  { items: [{ href: "/dashboard", label: "Overview", icon: LayoutDashboard }] },
  {
    label: "Coach",
    items: [
      { href: "/dashboard/practice", label: "Practice", icon: Mic, tile: "bg-[#5e5ce6]" },
      { href: "/mentor", label: "Code mentor", icon: Code2, tile: "bg-[#15803d]" },
    ],
  },
  {
    label: "Your progress",
    items: [
      { href: "/dashboard/history", label: "History", icon: History },
      { href: "/dashboard/notebook", label: "Notebook", icon: NotebookPen },
      { href: "/dashboard/settings", label: "Level & language", icon: Settings2 },
    ],
  },
];

export function AppSidebar({ streak, sessionCount }: { streak: number; sessionCount: number }) {
  const pathname = usePathname();
  const { user } = useUser();

  return (
    <Sidebar collapsible="icon">
      <nav aria-label="Main" className="contents">
        <SidebarHeader className="px-3 pt-3 group-data-[collapsible=icon]:px-2">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" className="px-1" render={<Link href="/" />}>
                <VoiceOrb size={22} rings={false} className="shrink-0" />
                <span className="grid flex-1 text-left leading-tight">
                  <span className="text-[16px] font-semibold tracking-[-0.01em]">Speakwise</span>
                  <span className="text-[13px] text-[var(--text-3)]">AI voice coach</span>
                </span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent className="gap-0">
          {groups.map((group, i) => (
            <SidebarGroup key={group.label ?? i} className="px-3 py-1.5 group-data-[collapsible=icon]:px-2">
              {group.label && (
                <SidebarGroupLabel className="text-[14px] font-medium text-[var(--text-3)]">
                  {group.label}
                </SidebarGroupLabel>
              )}
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                  {group.items.map((item) => (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        isActive={pathname === item.href}
                        tooltip={item.label}
                        render={<Link href={item.href} aria-current={pathname === item.href ? "page" : undefined} />}
                        className="group/nav h-[34px] rounded-md px-2 text-[15px] font-medium text-foreground max-md:h-11 data-active:[background:var(--side-active)]"
                      >
                        {item.tile ? (
                          <span
                            className={cn(
                              "-mx-0.5 flex size-[22px] shrink-0 items-center justify-center rounded-md text-white group-data-[collapsible=icon]:-m-[3px]",
                              item.tile,
                            )}
                          >
                            <item.icon className="size-3.5!" strokeWidth={1.75} />
                          </span>
                        ) : (
                          <item.icon
                            className="size-[18px]! text-[var(--text-3)] group-data-active/nav:text-foreground group-data-[collapsible=icon]:size-4!"
                            strokeWidth={1.5}
                          />
                        )}
                        <span>{item.label}</span>
                      </SidebarMenuButton>
                      {item.href === "/dashboard/history" && sessionCount > 0 && (
                        <SidebarMenuBadge className="top-[7px]! text-[14px] font-normal text-[var(--text-3)] max-md:top-3!">
                          {sessionCount}
                          <span className="sr-only"> calls</span>
                        </SidebarMenuBadge>
                      )}
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </SidebarContent>

        <SidebarFooter className="gap-3 p-3 group-data-[collapsible=icon]:p-2">
          <div className="flex gap-2 px-2 group-data-[collapsible=icon]:hidden">
            <Flame className="size-[18px] shrink-0 text-[var(--tone-orange)]" strokeWidth={1.5} />
            <div>
              <p className="text-[14px] leading-[18px] font-medium">
                {streak > 0 ? `${streak}-day streak` : "Start a streak"}
              </p>
              <p className="mt-0.5 text-[13px] leading-snug text-[var(--text-3)]">
                {streak > 0 ? "One short call a day keeps it going." : "Finish one call today to begin."}
              </p>
            </div>
          </div>
          <div className="flex min-w-0 items-center gap-2.5 rounded-[10px] border border-[var(--line)] border-b-[var(--line-deep)] bg-card p-2 group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-0.5">
            <UserButton />
            <div className="grid min-w-0 flex-1 leading-tight group-data-[collapsible=icon]:hidden">
              <span className="truncate text-[14px] font-medium">
                {user?.fullName || user?.username || "Your account"}
              </span>
              <span className="truncate text-[13px] text-[var(--text-3)]">
                {user?.primaryEmailAddress?.emailAddress}
              </span>
            </div>
          </div>
        </SidebarFooter>
      </nav>
      <SidebarRail />
    </Sidebar>
  );
}
