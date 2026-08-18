"use client";

import * as React from "react";
import { FileSpreadsheet, Upload } from "lucide-react";
import { cn } from "@/lib/utils";

const ACCEPT = ".csv,.xlsx,.xlsm,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export function Dropzone({
  onFile,
  busy,
}: {
  onFile: (file: File) => void;
  busy: boolean;
}) {
  const [dragging, setDragging] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  // การลาก/วางยิง dragenter-dragleave ซ้อนกันหลายชั้นจากลูก ๆ ต้องนับชั้นเอง
  const depth = React.useRef(0);

  function handleDrop(event: React.DragEvent) {
    event.preventDefault();
    depth.current = 0;
    setDragging(false);
    if (busy) return;
    const file = event.dataTransfer.files?.[0];
    if (file) onFile(file);
  }

  return (
    <div
      onDragEnter={(e) => {
        e.preventDefault();
        depth.current += 1;
        setDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        depth.current -= 1;
        if (depth.current <= 0) setDragging(false);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      className={cn(
        "rounded-2xl border-2 border-dashed p-8 text-center transition-colors sm:p-12",
        dragging ? "border-accent bg-accent/5" : "border-border bg-surface",
        busy && "opacity-60"
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        disabled={busy}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          // เคลียร์ค่า เพื่อให้เลือกไฟล์เดิมซ้ำได้
          e.target.value = "";
        }}
      />

      <div className="mx-auto flex max-w-sm flex-col items-center gap-3">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-surface-muted text-muted-foreground">
          {busy ? (
            <Upload className="h-6 w-6 animate-pulse" />
          ) : (
            <FileSpreadsheet className="h-6 w-6" />
          )}
        </span>
        <div>
          <p className="font-medium text-foreground">
            {busy ? "กำลังอ่านไฟล์…" : "ลากไฟล์มาวางที่นี่"}
          </p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            รองรับ .xlsx, .xlsm และ .csv ขนาดไม่เกิน 10 MB
          </p>
        </div>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="rounded-lg border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-muted disabled:opacity-50"
        >
          เลือกไฟล์จากเครื่อง
        </button>
      </div>
    </div>
  );
}
