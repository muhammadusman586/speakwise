"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Area, AreaChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import type { DashboardStats } from "@/lib/stats";

const config = {
  overall: { label: "Overall", color: "var(--brand-text)" },
  fluency: { label: "Fluency", color: "#4ea7fc" },
} satisfies ChartConfig;

type Series = Pick<DashboardStats, "trend" | "scoreChange"> & { id: string; title: string };

export function Progress({ series, initial }: { series: Series[]; initial?: string }) {
  const [type, setType] = useState(initial);
  const current = series.find((s) => s.id === type) ?? series[0];
  const { trend, scoreChange } = current;

  return (
    <Card className="gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Progress</h2>
        <select
          aria-label="Call type"
          className="min-h-11 max-w-full rounded-lg border bg-card px-2 text-sm"
          value={current.id}
          onChange={(e) => setType(e.target.value)}
        >
          {series.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
        </select>
      </div>
      <div aria-live="polite" className="flex flex-wrap items-center gap-3 text-sm text-[var(--text-2)]">
        <strong className="text-xl text-foreground tabular-nums">{trend.at(-1)?.overall} / 100</strong>
        {scoreChange === null ? "First call of this type" : scoreChange === 0 ? "No change" :
          `${scoreChange > 0 ? "+" : ""}${scoreChange} pts since your previous call of this type`}
      </div>
      {trend.length > 1 && (
        <>
          <ScoreChart data={trend} />
          <div className="flex items-center justify-center gap-2 text-[13px] text-[var(--text-2)]">
            <span className="w-5 border-t-2 border-brand-text" /> Overall
            <span className="ml-3 w-5 border-t-2 border-dashed border-[#4ea7fc]" /> Fluency
          </div>
        </>
      )}
    </Card>
  );
}

function ScoreChart({ data }: { data: DashboardStats["trend"] }) {
  return (
    <ChartContainer
      config={config}
      className="aspect-auto h-44 w-full sm:h-56"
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
        <Area isAnimationActive={false} dataKey="fluency" type="monotone" stroke="var(--color-fluency)" fill="none" strokeWidth={1.5} strokeOpacity={0.7} strokeDasharray="4 3" dot={false} />
        <Area isAnimationActive={false} dataKey="overall" type="monotone" stroke="var(--color-overall)" fill="url(#fill-overall)" strokeWidth={2.5} filter="url(#line-glow)" dot={{ r: 3.5, fill: "var(--surface-2)", stroke: "var(--brand-text)", strokeWidth: 2 }} activeDot={{ r: 5, fill: "#a8a7ff", stroke: "#0f1011" }} />
      </AreaChart>
    </ChartContainer>
  );
}
