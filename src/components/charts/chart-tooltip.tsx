"use client";

import * as React from "react";

/** กล่อง tooltip กลางที่ใช้ร่วมกันทุกกราฟ ให้หน้าตาสอดคล้องกัน */
export function TooltipBox({
  label,
  rows,
}: {
  label: React.ReactNode;
  rows: Array<{ key: string; label: string; value: string; color?: string }>;
}) {
  return (
    <div className="rounded-xl border border-border bg-surface px-3 py-2 shadow-lg">
      <p className="mb-1.5 text-[13px] font-medium text-foreground">{label}</p>
      <div className="space-y-1">
        {rows.map((row) => (
          <div key={row.key} className="flex items-center gap-2 text-xs">
            {row.color ? (
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: row.color }}
                aria-hidden
              />
            ) : null}
            <span className="text-muted-foreground">{row.label}</span>
            <span className="ml-auto font-medium text-foreground tabular">{row.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
