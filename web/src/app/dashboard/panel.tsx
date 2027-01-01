import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function PageBody({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-6 p-4 md:p-6", className)}>
      {children}
    </div>
  );
}

export function Panel({
  name,
  title,
  description,
  action,
  className,
  children,
}: {
  name?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Card data-name={name} className={cn("gap-4 p-4 sm:p-5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h3 className="text-[15px] leading-5 font-medium">{title}</h3>
          {description && <div className="mt-1 text-[13px] leading-5 text-[var(--text-3)]">{description}</div>}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}
