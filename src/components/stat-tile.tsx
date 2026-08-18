import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function StatTile({
  label,
  value,
  sublabel,
  icon,
  tone = "default",
  href,
}: {
  label: string;
  value: string;
  sublabel?: string;
  icon?: React.ReactNode;
  tone?: "default" | "ok" | "low" | "critical";
  href?: string;
}) {
  const toneClass = {
    default: "text-foreground",
    ok: "text-ok",
    low: "text-low",
    critical: "text-critical",
  }[tone];

  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] text-muted-foreground">{label}</p>
        {icon ? <span className="text-muted-foreground/70">{icon}</span> : null}
      </div>
      <p className={cn("mt-2 text-2xl font-semibold tabular", toneClass)}>{value}</p>
      {sublabel ? <p className="mt-1 text-xs text-muted-foreground">{sublabel}</p> : null}
    </>
  );

  const className = cn(
    "rounded-2xl border border-border bg-surface p-4 shadow-sm",
    href && "transition-colors hover:border-border-strong"
  );

  if (href) {
    return (
      <Link href={href} className={cn(className, "block")}>
        {body}
      </Link>
    );
  }
  return <div className={className}>{body}</div>;
}
