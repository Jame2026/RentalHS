// Chart colors resolve from the design tokens in styles/tokens.css.
export const chartColors = {
  collected: "var(--color-chart-collected)",
  billed: "var(--color-chart-billed)",
  occupied: "var(--color-chart-occupied)",
  available: "var(--color-chart-available)",
  reserved: "var(--color-chart-reserved)",
  maintenance: "var(--color-chart-maintenance)",
  outstanding: "var(--color-chart-outstanding)",
  trend: "var(--color-chart-trend)",
  grid: "var(--color-base-300)",
  axis: "var(--color-secondary-text)",
} as const;

export const axisTick = { fill: chartColors.axis, fontSize: 12 };

export const tooltipStyle = {
  borderRadius: 8,
  border: "1px solid var(--color-base-300)",
  background: "var(--color-base-100)",
  color: "var(--color-base-content)",
  fontSize: 12,
};
