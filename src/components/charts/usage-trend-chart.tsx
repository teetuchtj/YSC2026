"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "./use-chart-theme";
import { TooltipBox } from "./chart-tooltip";
import { fmtCompactCurrency, fmtCurrency, fmtNumber } from "@/lib/format";
import { EmptyState } from "@/components/ui/empty-state";

export type UsagePoint = {
  date: string;
  qty_used: number;
  usage_value: number;
  entries: number;
};

/**
 * แนวโน้มการใช้วัสดุย้อนหลัง
 *
 * วัดเป็น "มูลค่าที่เบิกใช้ (บาท)" ไม่ใช่จำนวนชิ้น เพราะวัสดุแต่ละชนิด
 * หน่วยนับต่างกัน จำนวนดิบจึงบวกรวมกันไม่ได้อย่างมีความหมาย
 */
export function UsageTrendChart({ data }: { data: UsagePoint[] }) {
  const theme = useChartTheme();

  const hasData = data.some((d) => d.entries > 0);
  if (!hasData) {
    return (
      <EmptyState
        title="ยังไม่มีประวัติการเบิกใช้"
        description="บันทึกการเบิกวัสดุจากหน้ารายการวัสดุ แล้วกราฟแนวโน้มจะเริ่มแสดงผลที่นี่"
      />
    );
  }

  const formatDay = (iso: string) =>
    new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short" }).format(new Date(iso));

  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: 4 }}>
          <defs>
            <linearGradient id="usage-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={theme["chart-series-1"]} stopOpacity={0.28} />
              <stop offset="100%" stopColor={theme["chart-series-1"]} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={theme["chart-grid"]} vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={formatDay}
            stroke={theme["chart-axis"]}
            tick={{ fill: theme["muted-foreground"], fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis
            tickFormatter={(v: number) => fmtCompactCurrency(v)}
            stroke={theme["chart-axis"]}
            tick={{ fill: theme["muted-foreground"], fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={72}
          />
          <Tooltip
            cursor={{ stroke: theme["chart-axis"], strokeDasharray: "4 4" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload as UsagePoint;
              return (
                <TooltipBox
                  label={new Intl.DateTimeFormat("th-TH", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  }).format(new Date(d.date))}
                  rows={[
                    {
                      key: "value",
                      label: "มูลค่าที่เบิกใช้",
                      value: fmtCurrency(d.usage_value, true),
                      color: theme["chart-series-1"],
                    },
                    { key: "qty", label: "จำนวนรวม", value: fmtNumber(d.qty_used) },
                    { key: "entries", label: "จำนวนรายการ", value: `${d.entries} รายการ` },
                  ]}
                />
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="usage_value"
            stroke={theme["chart-series-1"]}
            strokeWidth={2}
            fill="url(#usage-fill)"
            activeDot={{ r: 4, strokeWidth: 2, stroke: theme.surface }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
