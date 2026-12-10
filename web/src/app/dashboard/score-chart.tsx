"use client";

import { Area, AreaChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import type { DashboardStats } from "@/lib/stats";

const config = {
  overall: { label: "Overall", color: "var(--chart-1)" },
  fluency: { label: "Fluency", color: "var(--chart-3)" },
} satisfies ChartConfig;

export function ScoreChart({ data }: { data: DashboardStats["trend"] }) {
  return (
    <ChartContainer
      config={config}
      className="aspect-auto h-64 w-full"
      aria-label={`Overall score over your last ${data.length} calls, latest ${data.at(-1)?.overall ?? "none"} out of 100`}
    >
      <AreaChart data={data} margin={{ left: 0, right: 12, top: 12 }}>
        <defs>
          <linearGradient id="fill-overall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--color-overall)" stopOpacity={0.35} />
            <stop offset="95%" stopColor="var(--color-overall)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="session" tickLine={false} axisLine={false} tickMargin={8} tickFormatter={(n) => `#${n}`} />
        <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickLine={false} axisLine={false} width={36} />
        <ReferenceLine
          y={80}
          stroke="var(--muted-foreground)"
          strokeDasharray="4 4"
          label={{ value: "Goal 80", position: "insideTopRight", fontSize: 11, fill: "var(--muted-foreground)" }}
        />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) => {
                const p = payload?.[0]?.payload as DashboardStats["trend"][number] | undefined;
                return p ? `Call #${p.session} · ${p.label}` : "";
              }}
            />
          }
        />
        <Area dataKey="fluency" type="monotone" stroke="var(--color-fluency)" fill="none" strokeWidth={1.5} strokeDasharray="4 3" dot={false} />
        <Area dataKey="overall" type="monotone" stroke="var(--color-overall)" fill="url(#fill-overall)" strokeWidth={2.5} dot={{ r: 3, fill: "var(--color-overall)" }} activeDot={{ r: 5 }} />
      </AreaChart>
    </ChartContainer>
  );
}
