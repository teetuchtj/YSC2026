"use client";

import * as React from "react";

const TOKENS = [
  "chart-ok",
  "chart-low",
  "chart-critical",
  "chart-series-1",
  "chart-series-2",
  "chart-grid",
  "chart-axis",
  "surface",
  "foreground",
  "muted-foreground",
  "border",
] as const;

export type ChartTheme = Record<(typeof TOKENS)[number], string>;

const FALLBACK: ChartTheme = {
  "chart-ok": "#059669",
  "chart-low": "#ca8a04",
  "chart-critical": "#dc2626",
  "chart-series-1": "#2a78d6",
  "chart-series-2": "#eb6834",
  "chart-grid": "#e6e9ee",
  "chart-axis": "#94a3b8",
  surface: "#ffffff",
  foreground: "#0f172a",
  "muted-foreground": "#64748b",
  border: "#e2e8f0",
};

function read(): ChartTheme {
  const styles = getComputedStyle(document.documentElement);
  const out = { ...FALLBACK };
  for (const token of TOKENS) {
    const value = styles.getPropertyValue(`--${token}`).trim();
    if (value) out[token] = value;
  }
  return out;
}

/**
 * อ่านสีจริงจาก CSS custom properties แล้วส่งเป็นค่าสีให้ Recharts
 * (Recharts เขียนสีลงใน SVG attribute โดยตรง จึงต้องเป็นค่าสีจริง ไม่ใช่ var())
 * ติดตามการสลับโหมดสว่าง/มืดผ่าน MutationObserver บน <html class="dark">
 */
export function useChartTheme(): ChartTheme {
  const [theme, setTheme] = React.useState<ChartTheme>(FALLBACK);

  React.useEffect(() => {
    setTheme(read());
    const observer = new MutationObserver(() => setTheme(read()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  return theme;
}
