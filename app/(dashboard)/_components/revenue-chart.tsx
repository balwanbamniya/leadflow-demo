"use client";

import { useId } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { chartTick, chartTooltip } from "./chart-theme";

export function RevenueChart({
  data,
}: {
  data: { month: string; total: number }[];
}) {
  const gradientId = useId();

  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ left: -8, right: 4 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.28} />
            <stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="var(--hairline)" />
        <XAxis
          dataKey="month"
          interval={0}
          axisLine={{ stroke: "var(--foreground)", strokeOpacity: 0.75 }}
          tickLine={false}
          tick={chartTick}
        />
        <YAxis axisLine={false} tickLine={false} tick={chartTick} />
        <Tooltip cursor={{ stroke: "var(--border)" }} {...chartTooltip} />
        <Area
          type="monotone"
          dataKey="total"
          name="Revenue (₹)"
          stroke="var(--chart-2)"
          strokeWidth={2}
          fill={`url(#${gradientId})`}
          dot={{
            r: 3,
            fill: "var(--card)",
            stroke: "var(--chart-2)",
            strokeWidth: 2,
          }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
