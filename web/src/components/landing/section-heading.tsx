import { Badge } from "@/components/ui/badge";

export function SectionHeading({
  kicker,
  title,
  description,
}: {
  kicker: string;
  title: React.ReactNode;
  description?: string;
}) {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 text-center">
      <Badge variant="outline" className="h-6 rounded-full px-3 text-xs font-medium">
        {kicker}
      </Badge>
      <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{title}</h2>
      {description && <p className="text-muted-foreground text-base text-pretty sm:text-lg">{description}</p>}
    </div>
  );
}
