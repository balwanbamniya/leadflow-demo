"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { chartTick, chartTooltip } from "./chart-theme";

const statusLabels: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  quote_sent: "Quote Sent",
  won: "Won",
  lost: "Lost",
};

export function PipelineChart({
  data,
}: {
  data: { status: string; count: number }[];
}) {
  const chartData = data.map((row) => ({
    stage: statusLabels[row.status] ?? row.status,
    count: row.count,
  }));

  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={chartData} margin={{ left: -16, right: 4 }}>
        <CartesianGrid vertical={false} stroke="var(--hairline)" />
        <XAxis
          dataKey="stage"
          interval={0}
          axisLine={{ stroke: "var(--foreground)", strokeOpacity: 0.75 }}
          tickLine={false}
          tick={chartTick}
        />
        <YAxis
          allowDecimals={false}
          axisLine={false}
          tickLine={false}
          tick={chartTick}
        />
        <Tooltip cursor={{ fill: "var(--accent)" }} {...chartTooltip} />
        <Bar
          dataKey="count"
          name="Leads"
          fill="var(--chart-1)"
          radius={[2, 2, 0, 0]}
          maxBarSize={56}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
