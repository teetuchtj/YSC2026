"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Building2, Check, ChevronsUpDown, Plus } from "lucide-react";
import { selectSite } from "@/app/actions/sites";
import { cn } from "@/lib/utils";
import type { Site } from "@/lib/types";
import { useToast } from "@/components/ui/toast";
import { CreateSiteModal } from "@/components/create-site-modal";

export function SiteSwitcher({ sites, current }: { sites: Site[]; current: Site }) {
  const [open, setOpen] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { toast } = useToast();

  React.useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  function choose(siteId: string) {
    setOpen(false);
    if (siteId === current.id) return;
    startTransition(async () => {
      const result = await selectSite(siteId);
      if (!result.ok) toast(result.error, "error");
      else router.refresh();
    });
  }

  return (
    <>
      <div className="relative" ref={containerRef}>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          disabled={pending}
          aria-haspopup="listbox"
          aria-expanded={open}
          className={cn(
            "flex w-full items-center gap-2.5 rounded-xl border border-border bg-surface px-3 py-2.5 text-left transition-colors",
            "hover:bg-surface-muted disabled:opacity-60"
          )}
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Building2 className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-foreground">
              {current.name}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {current.location || "ไม่ได้ระบุสถานที่"}
            </span>
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>

        {open ? (
          <div
            role="listbox"
            className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-border bg-surface p-1.5 shadow-lg"
          >
            {sites.map((site) => (
              <button
                key={site.id}
                type="button"
                role="option"
                aria-selected={site.id === current.id}
                onClick={() => choose(site.id)}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-surface-muted"
              >
                <Check
                  className={cn(
                    "h-4 w-4 shrink-0",
                    site.id === current.id ? "text-foreground" : "text-transparent"
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-foreground">{site.name}</span>
                  {site.location ? (
                    <span className="block truncate text-xs text-muted-foreground">
                      {site.location}
                    </span>
                  ) : null}
                </span>
              </button>
            ))}
            <div className="my-1 border-t border-border" />
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setCreating(true);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-muted-foreground hover:bg-surface-muted hover:text-foreground"
            >
              <Plus className="h-4 w-4" />
              เพิ่มไซต์งานใหม่
            </button>
          </div>
        ) : null}
      </div>

      <CreateSiteModal open={creating} onClose={() => setCreating(false)} />
    </>
  );
}
