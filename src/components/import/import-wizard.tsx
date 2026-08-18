"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, FileSpreadsheet, TriangleAlert } from "lucide-react";
import {
  IMPORT_FIELDS,
  applyMapping,
  autoDetectMapping,
  missingRequiredFields,
  type ColumnMapping,
  type MappedResult,
} from "@/lib/import-mapping";
import { importMaterials, type ImportMode, type ImportSummary } from "@/app/actions/import";
import { materialStatus, daysToStockout, STATUS_LABEL } from "@/lib/domain";
import { fmtNumber, fmtCurrency, fmtInt } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/field";
import { StatusBadge } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";
import { Dropzone } from "./dropzone";

type ParsedFile = {
  name: string;
  headers: string[];
  rows: Record<string, unknown>[];
  totalRows: number;
  truncated: boolean;
  sheetName?: string;
};

type Step = "upload" | "map" | "review" | "done";

const STEPS: Array<{ key: Step; label: string }> = [
  { key: "upload", label: "เลือกไฟล์" },
  { key: "map", label: "จับคู่คอลัมน์" },
  { key: "review", label: "ตรวจสอบ" },
  { key: "done", label: "เสร็จสิ้น" },
];

const MODES: Array<{ value: ImportMode; label: string; description: string }> = [
  {
    value: "upsert",
    label: "อัปเดตและเพิ่มใหม่",
    description: "วัสดุชื่อเดิมจะถูกอัปเดต ชื่อใหม่จะถูกเพิ่มเข้ามา (แนะนำ)",
  },
  {
    value: "insert",
    label: "เพิ่มเฉพาะรายการใหม่",
    description: "ข้ามวัสดุที่มีชื่อซ้ำกับของเดิม ไม่แตะข้อมูลที่มีอยู่",
  },
  {
    value: "replace",
    label: "ล้างแล้วนำเข้าใหม่ทั้งหมด",
    description: "ลบวัสดุเดิมทั้งหมดของไซต์งานนี้ก่อน แล้วนำเข้าจากไฟล์",
  },
];

export function ImportWizard({ siteId, siteName }: { siteId: string; siteName: string }) {
  const [step, setStep] = React.useState<Step>("upload");
  const [busy, setBusy] = React.useState(false);
  const [file, setFile] = React.useState<ParsedFile | null>(null);
  const [mapping, setMapping] = React.useState<ColumnMapping>({});
  const [mode, setMode] = React.useState<ImportMode>("upsert");
  const [summary, setSummary] = React.useState<ImportSummary | null>(null);
  const { toast } = useToast();
  const router = useRouter();

  const mapped: MappedResult = React.useMemo(
    () => (file ? applyMapping(file.rows, mapping) : { rows: [], issues: [], validCount: 0 }),
    [file, mapping]
  );

  const missing = missingRequiredFields(mapping);

  async function onFile(selected: File) {
    setBusy(true);
    try {
      const body = new FormData();
      body.append("file", selected);
      const response = await fetch("/api/import/parse", { method: "POST", body });
      const payload = await response.json();

      if (!response.ok) throw new Error(payload?.error ?? "อ่านไฟล์ไม่สำเร็จ");

      const parsed: ParsedFile = { name: selected.name, ...payload };
      setFile(parsed);
      setMapping(autoDetectMapping(parsed.headers));
      setStep("map");

      if (parsed.truncated) {
        toast(
          `ไฟล์มี ${fmtInt(parsed.totalRows)} แถว — ระบบจะนำเข้า ${fmtInt(parsed.rows.length)} แถวแรก`,
          "info"
        );
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : "อ่านไฟล์ไม่สำเร็จ", "error");
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    setBusy(true);
    const result = await importMaterials(siteId, mapped.rows, mode);
    setBusy(false);

    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    setSummary(result.data);
    setStep("done");
    router.refresh();
  }

  function reset() {
    setFile(null);
    setMapping({});
    setSummary(null);
    setMode("upsert");
    setStep("upload");
  }

  return (
    <div className="space-y-5">
      <StepIndicator current={step} />

      {step === "upload" ? (
        <>
          <Dropzone onFile={onFile} busy={busy} />
          <Card className="p-5">
            <p className="text-[13px] font-medium text-foreground">ไฟล์ควรมีอะไรบ้าง</p>
            <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
              ต้องมีอย่างน้อย <strong className="text-foreground">ชื่อวัสดุ</strong> ส่วนคอลัมน์อื่น
              (หน่วย จำนวนคงเหลือ จุดสั่งซื้อ อัตราการใช้ต่อวัน ราคาต่อหน่วย ซัพพลายเออร์)
              ใส่เท่าที่มีได้ ระบบจะเดาการจับคู่คอลัมน์ให้ก่อน แล้วคุณปรับเองได้ในขั้นถัดไป
            </p>
          </Card>
        </>
      ) : null}

      {step === "map" && file ? (
        <MappingStep
          file={file}
          mapping={mapping}
          onChange={setMapping}
          missing={missing}
          mapped={mapped}
          onBack={reset}
          onNext={() => setStep("review")}
        />
      ) : null}

      {step === "review" && file ? (
        <ReviewStep
          file={file}
          mapped={mapped}
          mode={mode}
          onModeChange={setMode}
          siteName={siteName}
          busy={busy}
          onBack={() => setStep("map")}
          onCommit={commit}
        />
      ) : null}

      {step === "done" && summary ? <DoneStep summary={summary} onAgain={reset} /> : null}
    </div>
  );
}

function StepIndicator({ current }: { current: Step }) {
  const currentIndex = STEPS.findIndex((s) => s.key === current);

  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
      {STEPS.map((step, index) => {
        const state = index < currentIndex ? "done" : index === currentIndex ? "active" : "todo";
        return (
          <li key={step.key} className="flex items-center gap-2">
            <span
              className={cn(
                "grid h-6 w-6 place-items-center rounded-full text-[11px] font-semibold tabular",
                state === "active" && "bg-primary text-primary-foreground",
                state === "done" && "bg-ok-bg text-ok",
                state === "todo" && "bg-surface-muted text-muted-foreground"
              )}
            >
              {state === "done" ? <CheckCircle2 className="h-3.5 w-3.5" /> : index + 1}
            </span>
            <span className={cn(state === "todo" ? "text-muted-foreground" : "text-foreground")}>
              {step.label}
            </span>
            {index < STEPS.length - 1 ? (
              <span className="mx-1 h-px w-4 bg-border sm:w-8" aria-hidden />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function MappingStep({
  file,
  mapping,
  onChange,
  missing,
  mapped,
  onBack,
  onNext,
}: {
  file: ParsedFile;
  mapping: ColumnMapping;
  onChange: (m: ColumnMapping) => void;
  missing: string[];
  mapped: MappedResult;
  onBack: () => void;
  onNext: () => void;
}) {
  /** ค่าตัวอย่างจากแถวแรก ๆ ที่ไม่ว่าง ช่วยยืนยันว่าจับคู่ถูกคอลัมน์ */
  function sampleFor(header: string | null | undefined): string {
    if (!header) return "";
    for (const row of file.rows.slice(0, 8)) {
      const value = row[header];
      if (value !== null && value !== undefined && String(value).trim() !== "") {
        return String(value);
      }
    }
    return "";
  }

  const usedHeaders = new Set(Object.values(mapping).filter(Boolean) as string[]);

  return (
    <Card>
      <CardHeader
        title="จับคู่คอลัมน์"
        description={`ไฟล์ ${file.name}${file.sheetName ? ` · ชีต ${file.sheetName}` : ""} · ${fmtInt(file.totalRows)} แถว`}
        action={
          <span className="text-[13px] text-muted-foreground">
            อ่านได้ {fmtInt(mapped.validCount)} รายการ
          </span>
        }
      />

      <div className="divide-y divide-border">
        {IMPORT_FIELDS.map((field) => {
          const selected = mapping[field.key] ?? "";
          const sample = sampleFor(selected);
          return (
            <div
              key={field.key}
              className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:gap-4"
            >
              <div className="sm:w-56">
                <p className="text-sm font-medium text-foreground">
                  {field.label}
                  {field.required ? <span className="ml-1 text-critical">*</span> : null}
                </p>
              </div>

              <div className="sm:w-64">
                <Select
                  aria-label={`คอลัมน์สำหรับ${field.label}`}
                  value={selected}
                  onChange={(e) => onChange({ ...mapping, [field.key]: e.target.value || null })}
                  className={cn(
                    field.required && !selected && "border-critical"
                  )}
                >
                  <option value="">— ไม่ใช้ —</option>
                  {file.headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                      {usedHeaders.has(header) && header !== selected ? " (ใช้แล้ว)" : ""}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="min-w-0 flex-1">
                {sample ? (
                  <p className="truncate text-[13px] text-muted-foreground">
                    ตัวอย่าง: <span className="text-foreground">{sample}</span>
                  </p>
                ) : selected ? (
                  <p className="text-[13px] text-muted-foreground">คอลัมน์นี้ว่างในแถวแรก ๆ</p>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4">
        <div className="text-[13px]">
          {missing.length > 0 ? (
            <p className="flex items-center gap-1.5 text-critical">
              <TriangleAlert className="h-4 w-4" />
              ยังไม่ได้จับคู่: {missing.join(", ")}
            </p>
          ) : (
            <p className="text-muted-foreground">
              ฟิลด์ที่ไม่ได้จับคู่จะใช้ค่าเริ่มต้น (ตัวเลข = 0, หน่วย = &quot;หน่วย&quot;)
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onBack}>
            <ArrowLeft className="h-4 w-4" />
            เลือกไฟล์ใหม่
          </Button>
          <Button onClick={onNext} disabled={missing.length > 0 || mapped.validCount === 0}>
            ตรวจสอบข้อมูล
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </Card>
  );
}

function ReviewStep({
  file,
  mapped,
  mode,
  onModeChange,
  siteName,
  busy,
  onBack,
  onCommit,
}: {
  file: ParsedFile;
  mapped: MappedResult;
  mode: ImportMode;
  onModeChange: (m: ImportMode) => void;
  siteName: string;
  busy: boolean;
  onBack: () => void;
  onCommit: () => void;
}) {
  const preview = mapped.rows.slice(0, 30);
  const errors = mapped.issues.filter((i) => i.level === "error");
  const warnings = mapped.issues.filter((i) => i.level === "warning");
  const totalValue = mapped.rows.reduce((sum, r) => sum + r.qty_on_hand * r.unit_price, 0);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title="ตรวจสอบก่อนนำเข้า"
          description={`${file.name} → ไซต์งาน ${siteName}`}
          action={
            <div className="text-right">
              <p className="text-sm font-semibold text-foreground tabular">
                {fmtInt(mapped.validCount)} รายการ
              </p>
              <p className="text-xs text-muted-foreground">
                มูลค่ารวม {fmtCurrency(totalValue)}
              </p>
            </div>
          }
        />

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-4 py-2.5 font-medium">ชื่อวัสดุ</th>
                <th className="px-4 py-2.5 font-medium">หน่วย</th>
                <th className="px-4 py-2.5 text-right font-medium">คงเหลือ</th>
                <th className="px-4 py-2.5 text-right font-medium">จุดสั่งซื้อ</th>
                <th className="px-4 py-2.5 text-right font-medium">ใช้/วัน</th>
                <th className="px-4 py-2.5 text-right font-medium">ราคา/หน่วย</th>
                <th className="px-4 py-2.5 font-medium">ซัพพลายเออร์</th>
                <th className="px-4 py-2.5 font-medium">สถานะที่จะได้</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {preview.map((row, index) => {
                const status = materialStatus(row);
                const days = daysToStockout(row.qty_on_hand, row.usage_rate_per_day);
                return (
                  <tr key={`${row.name}-${index}`}>
                    <td className="max-w-[240px] truncate px-4 py-2.5 text-foreground">
                      {row.name}
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{row.unit}</td>
                    <td className="px-4 py-2.5 text-right tabular">{fmtNumber(row.qty_on_hand)}</td>
                    <td className="px-4 py-2.5 text-right tabular">
                      {fmtNumber(row.reorder_point)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular">
                      {fmtNumber(row.usage_rate_per_day)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular">{fmtNumber(row.unit_price)}</td>
                    <td className="max-w-[160px] truncate px-4 py-2.5 text-muted-foreground">
                      {row.supplier_name ?? "-"}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="flex items-center gap-2">
                        <StatusBadge status={status} />
                        {days !== null ? (
                          <span className="text-xs text-muted-foreground tabular">
                            {fmtNumber(days, 1)} วัน
                          </span>
                        ) : null}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {mapped.rows.length > preview.length ? (
          <p className="border-t border-border px-5 py-3 text-[13px] text-muted-foreground">
            แสดง {preview.length} แถวแรกจากทั้งหมด {fmtInt(mapped.rows.length)} แถว
          </p>
        ) : null}
      </Card>

      {mapped.issues.length > 0 ? (
        <Card>
          <CardHeader
            title="ข้อสังเกตจากไฟล์"
            description={`พบปัญหา ${errors.length} รายการ และคำเตือน ${warnings.length} รายการ`}
          />
          <ul className="max-h-56 space-y-1.5 overflow-y-auto px-5 py-4 text-[13px]">
            {mapped.issues.slice(0, 50).map((issue, index) => (
              <li key={index} className="flex items-start gap-2">
                <span
                  className={cn(
                    "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
                    issue.level === "error" ? "bg-critical" : "bg-low"
                  )}
                  aria-hidden
                />
                <span className="text-muted-foreground">
                  <span className="text-foreground">แถวที่ {issue.rowIndex}:</span> {issue.message}
                </span>
              </li>
            ))}
            {mapped.issues.length > 50 ? (
              <li className="text-muted-foreground">
                …และอีก {mapped.issues.length - 50} รายการ
              </li>
            ) : null}
          </ul>
        </Card>
      ) : null}

      <Card>
        <CardHeader title="วิธีนำเข้า" description="เลือกว่าจะทำอย่างไรกับข้อมูลที่มีอยู่เดิม" />
        <div className="space-y-2 px-5 py-4">
          {MODES.map((option) => (
            <label
              key={option.value}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors",
                mode === option.value
                  ? "border-border-strong bg-surface-muted"
                  : "border-border hover:bg-surface-muted/60"
              )}
            >
              <input
                type="radio"
                name="import-mode"
                value={option.value}
                checked={mode === option.value}
                onChange={() => onModeChange(option.value)}
                className="mt-1"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-foreground">{option.label}</span>
                <span className="mt-0.5 block text-[13px] text-muted-foreground">
                  {option.description}
                </span>
              </span>
            </label>
          ))}
        </div>
        {mode === "replace" ? (
          <p className="mx-5 mb-4 flex items-start gap-2 rounded-xl bg-critical-bg px-3 py-2.5 text-[13px] text-critical">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            วัสดุเดิมทั้งหมดของไซต์งานนี้จะถูกลบ รวมถึงประวัติการเบิกใช้และใบสั่งซื้อที่ผูกอยู่
          </p>
        ) : null}
      </Card>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onBack} disabled={busy}>
          <ArrowLeft className="h-4 w-4" />
          กลับไปแก้การจับคู่
        </Button>
        <Button onClick={onCommit} disabled={busy || mapped.validCount === 0}>
          {busy ? "กำลังนำเข้า…" : `นำเข้า ${fmtInt(mapped.validCount)} รายการ`}
        </Button>
      </div>
    </div>
  );
}

function DoneStep({ summary, onAgain }: { summary: ImportSummary; onAgain: () => void }) {
  const stats = [
    { label: "เพิ่มใหม่", value: summary.inserted },
    { label: "อัปเดต", value: summary.updated },
    { label: "ข้าม", value: summary.skipped },
    { label: "ซัพพลายเออร์ใหม่", value: summary.suppliers_created },
  ];

  return (
    <Card className="p-6">
      <div className="flex flex-col items-center gap-4 text-center">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-ok-bg text-ok">
          <CheckCircle2 className="h-6 w-6" />
        </span>
        <div>
          <p className="text-lg font-semibold text-foreground">นำเข้าข้อมูลเรียบร้อย</p>
          <p className="mt-1 text-sm text-muted-foreground">
            ระบบคำนวณสถานะและจุดสั่งซื้อให้อัตโนมัติแล้ว
          </p>
        </div>

        <dl className="grid w-full max-w-lg grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-xl border border-border p-3">
              <dt className="text-xs text-muted-foreground">{stat.label}</dt>
              <dd className="mt-1 text-xl font-semibold text-foreground tabular">
                {fmtInt(stat.value)}
              </dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/materials">
            <Button>
              ดูรายการวัสดุ
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link href="/">
            <Button variant="secondary">ไปที่แดชบอร์ด</Button>
          </Link>
          <Button variant="ghost" onClick={onAgain}>
            <FileSpreadsheet className="h-4 w-4" />
            นำเข้าไฟล์อื่น
          </Button>
        </div>
      </div>
    </Card>
  );
}
