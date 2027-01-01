import { Suspense } from "react";
import { AppSidebar } from "@/components/app/app-sidebar";
import { TimeZoneSync } from "@/components/app/time-zone-sync";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { learnerTimeZone } from "@/lib/learner-time-zone";
import { dashboardStats } from "@/lib/stats";
import { loadDashboardData } from "./data";
import Loading from "./loading";
import "./dashboard.css";

async function Shell({ children }: { children: React.ReactNode }) {
  const [{ sessions }, timeZone] = await Promise.all([loadDashboardData(), learnerTimeZone()]);
  const stats = dashboardStats(sessions, timeZone);
  return (
    <SidebarProvider className="dash" style={{ "--sidebar-width": "268px" } as React.CSSProperties}>
      <TimeZoneSync shown={timeZone} />
      <AppSidebar streak={stats.streak} sessionCount={sessions.length} />
      <SidebarInset id="main" tabIndex={-1}>
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider>
      <Suspense fallback={<Loading />}>
        <Shell>{children}</Shell>
      </Suspense>
    </TooltipProvider>
  );
}
