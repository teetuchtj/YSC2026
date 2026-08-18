import { fmtDateTime } from "@/lib/format";

export function PrintReportHeader({
  title,
  siteName,
  location,
  meta,
}: {
  title: string;
  siteName: string;
  location?: string | null;
  meta?: string;
}) {
  return (
    <header className="mb-4 border-b border-border pb-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold text-foreground">{title}</h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {siteName}
            {location ? ` · ${location}` : ""}
          </p>
        </div>
        <div className="text-right text-[11px] text-muted-foreground">
          <p>พิมพ์เมื่อ {fmtDateTime(new Date())}</p>
          {meta ? <p className="mt-0.5">{meta}</p> : null}
        </div>
      </div>
    </header>
  );
}
