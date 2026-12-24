"use client";

import { Area, AreaChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import type { DashboardStats } from "@/lib/stats";

const config = {
  overall: { label: "Overall", color: "var(--brand-text)" },
  fluency: { label: "Fluency", color: "#4ea7fc" },
} satisfies ChartConfig;

export function ScoreChart({ data }: { data: DashboardStats["trend"] }) {
  return (
    <ChartContainer
      config={config}
      className="aspect-auto h-64 w-full"
      role="group"
      aria-label={`Overall score over your last ${data.length} calls, latest ${data.at(-1)?.overall ?? "none"} out of 100`}
    >
      <AreaChart data={data} margin={{ left: 0, right: 12, top: 12 }}>
        <defs>
          <linearGradient id="fill-overall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7170ff" stopOpacity={0.45} />
            <stop offset="100%" stopColor="#7170ff" stopOpacity={0} />
          </linearGradient>
          <filter id="line-glow" x="-10%" y="-50%" width="120%" height="200%">
            <feGaussianBlur stdDeviation="4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="session" tickLine={false} axisLine={false} tickMargin={8} tickFormatter={(n) => `#${n}`} tick={{ fill: "var(--text-4)", fontSize: 11 }} />
        <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickLine={false} axisLine={false} width={36} tick={{ fill: "var(--text-4)", fontSize: 11 }} />
        <ReferenceLine
          y={80}
          stroke="var(--grid-strong)"
          strokeDasharray="4 4"
          label={{ value: "Goal 80", position: "insideTopRight", fontSize: 11, fill: "var(--text-3)" }}
        />
        <ChartTooltip
          cursor={{ stroke: "var(--grid-strong)" }}
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) => {
                const p = payload?.[0]?.payload as DashboardStats["trend"][number] | undefined;
                return p ? `Call #${p.session} · ${p.label}` : "";
              }}
            />
          }
        />
        <Area dataKey="fluency" type="monotone" stroke="var(--color-fluency)" fill="none" strokeWidth={1.5} strokeOpacity={0.7} strokeDasharray="4 3" dot={false} />
        <Area dataKey="overall" type="monotone" stroke="var(--color-overall)" fill="url(#fill-overall)" strokeWidth={2.5} filter="url(#line-glow)" dot={{ r: 3.5, fill: "var(--surface-2)", stroke: "var(--brand-text)", strokeWidth: 2 }} activeDot={{ r: 5, fill: "#a8a7ff", stroke: "#0f1011" }} />
      </AreaChart>
    </ChartContainer>
  );
}
