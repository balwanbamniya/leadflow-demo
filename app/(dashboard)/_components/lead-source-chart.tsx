"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { chartTick, chartTooltip } from "./chart-theme";

const sourceLabels: Record<string, string> = {
  website: "Website",
  whatsapp: "WhatsApp",
  email: "Email",
  phone: "Phone",
  referral: "Referral",
  direct: "Direct",
  other: "Other",
};

/** Enquiries per channel with the won share beside them — which channel actually brings work. */
export function LeadSourceChart({
  data,
}: {
  data: { source: string; total: number; won: number }[];
}) {
  const chartData = data.map((row) => ({
    source: sourceLabels[row.source] ?? row.source,
    Enquiries: row.total,
    Won: row.won,
  }));
  return (
    <ResponsiveContainer
      width="100%"
      height={Math.max(160, chartData.length * 44 + 40)}
    >
      <BarChart
        data={chartData}
        layout="vertical"
        margin={{ left: 8, right: 12 }}
        barGap={2}
      >
        <CartesianGrid horizontal={false} stroke="var(--hairline)" />
        <XAxis
          type="number"
          allowDecimals={false}
          axisLine={false}
          tickLine={false}
          tick={chartTick}
        />
        <YAxis
          type="category"
          dataKey="source"
          width={76}
          axisLine={{ stroke: "var(--foreground)", strokeOpacity: 0.75 }}
          tickLine={false}
          tick={chartTick}
        />
        <Tooltip cursor={{ fill: "var(--accent)" }} {...chartTooltip} />
        <Legend
          iconType="square"
          iconSize={8}
          wrapperStyle={{ fontSize: 11, color: "var(--muted-foreground)" }}
        />
        <Bar
          dataKey="Enquiries"
          fill="var(--chart-1)"
          radius={[0, 2, 2, 0]}
          maxBarSize={14}
        />
        <Bar
          dataKey="Won"
          fill="var(--chart-2)"
          radius={[0, 2, 2, 0]}
          maxBarSize={14}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
