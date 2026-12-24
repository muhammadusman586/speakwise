import { Suspense } from "react";
import { AppSidebar } from "@/components/app/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { dashboardStats } from "@/lib/stats";
import { loadDashboardData } from "./data";
import Loading from "./loading";

async function Shell({ children }: { children: React.ReactNode }) {
  const { sessions } = await loadDashboardData();
  const stats = dashboardStats(sessions);
  return (
    <SidebarProvider>
      <AppSidebar streak={stats.streak} sessionCount={sessions.length} />
      <SidebarInset id="main" tabIndex={-1}>{children}</SidebarInset>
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
