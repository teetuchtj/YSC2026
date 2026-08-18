"use client";

import * as React from "react";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * เซลล์แก้ไขในตาราง — คลิกเพื่อแก้ Enter เพื่อบันทึก Esc เพื่อยกเลิก
 * ถ้าบันทึกไม่สำเร็จจะย้อนค่ากลับเป็นค่าเดิม
 */
export function EditableCell({
  value,
  display,
  align = "left",
  type = "text",
  disabled,
  onSave,
  ariaLabel,
}: {
  value: string;
  display: React.ReactNode;
  align?: "left" | "right";
  type?: "text" | "number";
  disabled?: boolean;
  onSave: (next: string) => Promise<boolean>;
  ariaLabel: string;
}) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(value);
  const [saving, setSaving] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  function start() {
    if (disabled || saving) return;
    setDraft(value);
    setEditing(true);
  }

  async function commit() {
    if (draft === value) {
      setEditing(false);
      return;
    }
    setSaving(true);
    const success = await onSave(draft);
    setSaving(false);
    setEditing(false);
    if (!success) setDraft(value);
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={start}
        disabled={disabled}
        aria-label={`แก้ไข${ariaLabel}`}
        className={cn(
          "-mx-1.5 w-[calc(100%+0.75rem)] rounded px-1.5 py-1 transition-colors",
          align === "right" ? "text-right" : "text-left",
          !disabled && "hover:bg-surface-muted",
          saving && "opacity-50",
          disabled && "cursor-default"
        )}
      >
        {display}
      </button>
    );
  }

  return (
    <span className="flex items-center gap-1">
      <input
        ref={inputRef}
        type={type}
        inputMode={type === "number" ? "decimal" : undefined}
        step={type === "number" ? "any" : undefined}
        min={type === "number" ? 0 : undefined}
        value={draft}
        aria-label={ariaLabel}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void commit();
          }
          if (e.key === "Escape") {
            e.preventDefault();
            setDraft(value);
            setEditing(false);
          }
        }}
        onBlur={(e) => {
          // ไม่ปิดถ้ากำลังกดปุ่มยืนยัน/ยกเลิกที่อยู่ข้าง ๆ
          if (e.relatedTarget instanceof HTMLElement && e.relatedTarget.dataset.cellAction) return;
          void commit();
        }}
        className={cn(
          "-my-1 w-full min-w-0 rounded border border-border-strong bg-surface px-1.5 py-1 text-sm",
          align === "right" && "text-right"
        )}
      />
      <button
        type="button"
        data-cell-action="save"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => void commit()}
        className="shrink-0 rounded p-0.5 text-ok hover:bg-surface-muted"
        aria-label="บันทึก"
      >
        <Check className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        data-cell-action="cancel"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          setDraft(value);
          setEditing(false);
        }}
        className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-surface-muted"
        aria-label="ยกเลิก"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </span>
  );
}
