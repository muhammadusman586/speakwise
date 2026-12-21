import { Kicker } from "./frame";
import { Reveal } from "./reveal";

export function SectionHeading({
  kicker,
  title,
  description,
  children,
}: {
  kicker: string;
  title: React.ReactNode;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <Reveal className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
      <div className="flex max-w-2xl flex-col gap-4">
        <Kicker>{kicker}</Kicker>
        <h2 className="title text-4xl text-balance sm:text-[44px]">{title}</h2>
        {description && <p className="max-w-xl text-lg text-muted-foreground text-pretty">{description}</p>}
      </div>
      {children}
    </Reveal>
  );
}
