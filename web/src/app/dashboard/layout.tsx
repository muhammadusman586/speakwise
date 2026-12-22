import { TooltipProvider } from "@/components/ui/tooltip";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider>
      <div className="flex min-h-svh flex-col max-md:has-[nav]:pb-[calc(4rem+env(safe-area-inset-bottom))]">
        {children}
      </div>
    </TooltipProvider>
  );
}
