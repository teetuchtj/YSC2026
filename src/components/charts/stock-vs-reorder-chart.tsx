"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "./use-chart-theme";
import { TooltipBox } from "./chart-tooltip";
import { fmtNumber, fmtDays } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/domain";
import type { MaterialRow } from "@/lib/types";
import { EmptyState } from "@/components/ui/empty-state";

type Datum = {
  id: string;
  name: string;
  percent: number;
  qty: number;
  reorder: number;
  unit: string;
  status: MaterialRow["status"];
  days: number | null;
};

/**
 * ระดับสต๊อกเทียบจุดสั่งซื้อ
 *
 * แกน X เป็น "% ของจุดสั่งซื้อ" ไม่ใช่จำนวนดิบ เพราะวัสดุแต่ละชนิดใช้หน่วย
 * ต่างกัน (ถุง/เส้น/คิว) การเอาจำนวนดิบมาวางแกนเดียวกันจะเทียบกันไม่ได้
 * เส้นอ้างอิงที่ 100% คือจุดสั่งซื้อ — ต่ำกว่านั้นคือต้องสั่งเพิ่ม
 */
export function StockVsReorderChart({ materials }: { materials: MaterialRow[] }) {
  const theme = useChartTheme();

  const data = React.useMemo<Datum[]>(() => {
    return materials
      .filter((m) => m.reorder_point > 0)
      .map((m) => ({
        id: m.id,
        name: m.name,
        percent: Math.round((m.qty_on_hand / m.reorder_point) * 100),
        qty: m.qty_on_hand,
        reorder: m.reorder_point,
        unit: m.unit,
        status: m.status,
        days: m.days_to_stockout,
      }))
      .sort((a, b) => a.percent - b.percent)
      .slice(0, 12);
  }, [materials]);

  const colorFor = React.useCallback(
    (status: MaterialRow["status"]) =>
      status === "critical"
        ? theme["chart-critical"]
        : status === "low"
          ? theme["chart-low"]
          : theme["chart-ok"],
    [theme]
  );

  if (data.length === 0) {
    return (
      <EmptyState
        title="ยังไม่มีข้อมูลพอจะแสดงกราฟ"
        description="กราฟนี้ต้องการวัสดุที่กำหนดจุดสั่งซื้อไว้มากกว่า 0 — ตั้งค่าได้ในหน้ารายการวัสดุ"
      />
    );
  }

  const maxPercent = Math.max(150, ...data.map((d) => d.percent));
  // ขีดแกนเป็นเลขกลมทุก 50% อ่านง่ายกว่าให้ Recharts แบ่งเอง (0, 55, 110, 165…)
  const ticks = Array.from({ length: Math.floor(maxPercent / 50) + 1 }, (_, i) => i * 50);

  return (
    <div>
      <div style={{ height: Math.max(data.length * 38 + 64, 220) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 24, right: 56, bottom: 8, left: 8 }}
            barCategoryGap={8}
          >
            <XAxis
              type="number"
              domain={[0, maxPercent]}
              ticks={ticks}
              tickFormatter={(v: number) => `${v}%`}
              stroke={theme["chart-axis"]}
              tick={{ fill: theme["muted-foreground"], fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={130}
              stroke={theme["chart-axis"]}
              tick={{ fill: theme.foreground, fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              interval={0}
            />
            <ReferenceLine
              x={100}
              stroke={theme["chart-axis"]}
              strokeDasharray="4 4"
              label={{
                value: "จุดสั่งซื้อ",
                position: "top",
                fill: theme["muted-foreground"],
                fontSize: 11,
              }}
            />
            <Tooltip
              cursor={{ fill: theme["chart-grid"], fillOpacity: 0.5 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as Datum;
                return (
                  <TooltipBox
                    label={d.name}
                    rows={[
                      {
                        key: "status",
                        label: "สถานะ",
                        value: STATUS_LABEL[d.status],
                        color: colorFor(d.status),
                      },
                      {
                        key: "qty",
                        label: "คงเหลือ",
                        value: `${fmtNumber(d.qty)} ${d.unit}`,
                      },
                      {
                        key: "reorder",
                        label: "จุดสั่งซื้อ",
                        value: `${fmtNumber(d.reorder)} ${d.unit}`,
                      },
                      { key: "pct", label: "คิดเป็น", value: `${d.percent}%` },
                      { key: "days", label: "จะหมดใน", value: fmtDays(d.days) },
                    ]}
                  />
                );
              }}
            />
            <Bar dataKey="percent" radius={[0, 4, 4, 0]} isAnimationActive={false}>
              {data.map((d) => (
                <Cell key={d.id} fill={colorFor(d.status)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* ระบุสถานะด้วยข้อความกำกับเสมอ ไม่ให้สีเป็นตัวสื่อความหมายเพียงอย่างเดียว */}
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 px-2 text-xs text-muted-foreground">
        {(["critical", "low", "ok"] as const).map((status) => (
          <li key={status} className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: colorFor(status) }}
              aria-hidden
            />
            {STATUS_LABEL[status]}
          </li>
        ))}
      </ul>
    </div>
  );
}
