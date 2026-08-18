"use client";

import * as React from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartTheme } from "./use-chart-theme";
import { TooltipBox } from "./chart-tooltip";
import { fmtCompactCurrency, fmtCurrency, fmtInt } from "@/lib/format";
import { EmptyState } from "@/components/ui/empty-state";

export type CategoryValue = {
  category: string;
  stock_value: number;
  material_count: number;
};

/** มูลค่าสต๊อกแยกตามหมวดหมู่ — ขนาดเดียว (บาท) จึงเทียบกันตรง ๆ ได้ */
export function StockValueChart({ data }: { data: CategoryValue[] }) {
  const theme = useChartTheme();
  const rows = React.useMemo(() => data.slice(0, 8), [data]);

  if (rows.length === 0) {
    return (
      <EmptyState
        title="ยังไม่มีมูลค่าสต๊อก"
        description="เพิ่มราคาต่อหน่วยให้วัสดุ เพื่อให้ระบบคำนวณมูลค่าสต๊อกได้"
      />
    );
  }

  return (
    <div style={{ height: Math.max(rows.length * 40 + 40, 180) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={rows}
          layout="vertical"
          margin={{ top: 8, right: 20, bottom: 8, left: 8 }}
          barCategoryGap={10}
        >
          <XAxis
            type="number"
            tickFormatter={(v: number) => fmtCompactCurrency(v)}
            stroke={theme["chart-axis"]}
            tick={{ fill: theme["muted-foreground"], fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="category"
            width={130}
            stroke={theme["chart-axis"]}
            tick={{ fill: theme.foreground, fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            interval={0}
          />
          <Tooltip
            cursor={{ fill: theme["chart-grid"], fillOpacity: 0.5 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload as CategoryValue;
              return (
                <TooltipBox
                  label={d.category}
                  rows={[
                    {
                      key: "value",
                      label: "มูลค่าสต๊อก",
                      value: fmtCurrency(d.stock_value, true),
                      color: theme["chart-series-1"],
                    },
                    {
                      key: "count",
                      label: "จำนวนวัสดุ",
                      value: `${fmtInt(d.material_count)} รายการ`,
                    },
                  ]}
                />
              );
            }}
          />
          <Bar
            dataKey="stock_value"
            fill={theme["chart-series-1"]}
            radius={[0, 4, 4, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
