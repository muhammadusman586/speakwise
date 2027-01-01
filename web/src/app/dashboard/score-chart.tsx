"use client";

import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import type { DashboardStats } from "@/lib/stats";

const config = {
  overall: { label: "Overall", color: "var(--tone-purple)" },
  fluency: { label: "Fluency", color: "var(--text-4)" },
} satisfies ChartConfig;

export function ScoreChart({ data }: { data: DashboardStats["trend"] }) {
  return (
    <ChartContainer
      config={config}
      className="aspect-auto h-64 w-full flex-1"
      role="group"
      aria-label={`Overall score over your last ${data.length} calls, latest ${data.at(-1)?.overall ?? "none"} out of 100`}
    >
      <LineChart data={data} margin={{ left: 0, right: 12, top: 12 }}>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis
          dataKey="session"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          tickFormatter={(n) => `#${n}`}
          tick={{ fill: "var(--text-4)", fontSize: 12 }}
        />
        <YAxis
          domain={[0, 100]}
          ticks={[0, 25, 50, 75, 100]}
          tickLine={false}
          axisLine={false}
          width={36}
          tick={{ fill: "var(--text-4)", fontSize: 12 }}
        />
        <ReferenceLine
          y={80}
          stroke="var(--grid-strong)"
          strokeDasharray="4 4"
          label={{ value: "Goal 80", position: "insideBottomLeft", fontSize: 12, fill: "var(--text-3)" }}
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
        <Line
          dataKey="fluency"
          type="linear"
          stroke="var(--color-fluency)"
          strokeWidth={1.5}
          strokeDasharray="4 4"
          dot={false}
        />
        <Line
          dataKey="overall"
          type="linear"
          stroke="var(--color-overall)"
          strokeWidth={2}
          dot={{ r: 3, fill: "var(--card)", stroke: "var(--color-overall)", strokeWidth: 2 }}
          activeDot={{ r: 5, fill: "var(--color-overall)", stroke: "var(--card)" }}
        />
      </LineChart>
    </ChartContainer>
  );
}
