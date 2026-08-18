import { cn } from "@/lib/utils";
import { STATUS_LABEL } from "@/lib/domain";
import type { MaterialStatus, PoStatus } from "@/lib/types";
import { PO_STATUS_LABEL } from "@/lib/domain";

const STATUS_STYLE: Record<MaterialStatus, string> = {
  ok: "bg-ok-bg text-ok",
  low: "bg-low-bg text-low",
  critical: "bg-critical-bg text-critical",
};

export function StatusBadge({
  status,
  className,
}: {
  status: MaterialStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        STATUS_STYLE[status],
        className
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  );
}

const PO_STYLE: Record<PoStatus, string> = {
  pending: "bg-low-bg text-low",
  ordered: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  received: "bg-ok-bg text-ok",
  cancelled: "bg-surface-muted text-muted-foreground",
};

export function PoStatusBadge({ status, className }: { status: PoStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        PO_STYLE[status],
        className
      )}
    >
      {PO_STATUS_LABEL[status]}
    </span>
  );
}
