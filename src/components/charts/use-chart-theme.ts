"use client";

import * as React from "react";
import { useDarkMode } from "@/components/use-dark-mode";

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

/** ค่าสำรองเมื่อยังอ่าน CSS ไม่ได้ (เรนเดอร์ฝั่งเซิร์ฟเวอร์) — ตรงกับโทเคนใน globals.css */
const LIGHT_FALLBACK: ChartTheme = {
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

const DARK_FALLBACK: ChartTheme = {
  "chart-ok": "#0ea371",
  "chart-low": "#c98500",
  "chart-critical": "#e34948",
  "chart-series-1": "#3987e5",
  "chart-series-2": "#d95926",
  "chart-grid": "#23324c",
  "chart-axis": "#64748b",
  surface: "#111c30",
  foreground: "#e2e8f0",
  "muted-foreground": "#94a3b8",
  border: "#24334d",
};

function readTokens(dark: boolean): ChartTheme {
  const styles = getComputedStyle(document.documentElement);
  const out = { ...(dark ? DARK_FALLBACK : LIGHT_FALLBACK) };
  for (const token of TOKENS) {
    const value = styles.getPropertyValue(`--${token}`).trim();
    if (value) out[token] = value;
  }
  return out;
}

/**
 * อ่านสีจริงจาก CSS custom properties แล้วส่งให้ Recharts
 * (Recharts เขียนสีลงใน SVG attribute โดยตรง จึงต้องเป็นค่าสีจริง ไม่ใช่ var())
 * คำนวณใหม่เมื่อสลับโหมดสว่าง/มืดเท่านั้น
 */
export function useChartTheme(): ChartTheme {
  const dark = useDarkMode();
  return React.useMemo(() => {
    if (typeof document === "undefined") return dark ? DARK_FALLBACK : LIGHT_FALLBACK;
    return readTokens(dark);
  }, [dark]);
}
