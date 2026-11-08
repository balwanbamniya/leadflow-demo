/** Shared Recharts styling so charts follow the theme tokens. */

export const chartTick = {
  fill: "var(--muted-foreground)",
  fontSize: 11,
  fontVariantNumeric: "tabular-nums",
};

export const chartTooltip = {
  contentStyle: {
    background: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: 4,
    color: "var(--popover-foreground)",
    fontSize: 12,
  },
  labelStyle: { color: "var(--muted-foreground)", marginBottom: 4 },
  itemStyle: { color: "var(--popover-foreground)" },
};
