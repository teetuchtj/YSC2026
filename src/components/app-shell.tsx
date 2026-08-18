"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Upload,
  Boxes,
  ClipboardList,
  Settings,
  Menu,
  X,
  LogOut,
  HardHat,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Site } from "@/lib/types";
import { SiteSwitcher } from "@/components/site-switcher";
import { ThemeToggle } from "@/components/theme-toggle";

const NAV = [
  { href: "/", label: "แดชบอร์ด", icon: LayoutDashboard },
  { href: "/import", label: "นำเข้าข้อมูล", icon: Upload },
  { href: "/materials", label: "รายการวัสดุ", icon: Boxes },
  { href: "/purchase-orders", label: "ใบสั่งซื้อ", icon: ClipboardList },
  { href: "/settings", label: "ตั้งค่า", icon: Settings },
] as const;

export function AppShell({
  sites,
  site,
  email,
  reorderCount,
  children,
}: {
  sites: Site[];
  site: Site;
  email: string | null;
  reorderCount: number;
  children: React.ReactNode;
}) {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const pathname = usePathname();

  React.useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const nav = (
    <nav className="space-y-1">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
              active
                ? "bg-primary text-primary-foreground font-medium"
                : "text-muted-foreground hover:bg-surface-muted hover:text-foreground"
            )}
          >
            <Icon className="h-[18px] w-[18px] shrink-0" />
            <span className="flex-1">{label}</span>
            {href === "/purchase-orders" && reorderCount > 0 ? (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-semibold tabular",
                  active ? "bg-primary-foreground/20" : "bg-critical-bg text-critical"
                )}
              >
                {reorderCount}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      {/* Sidebar — เดสก์ท็อป */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-border bg-surface lg:flex">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-white">
            <HardHat className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">สต๊อกวัสดุก่อสร้าง</p>
            <p className="truncate text-[11px] text-muted-foreground">Material Stock &amp; Reorder</p>
          </div>
        </div>

        <div className="px-3 pb-3">
          <SiteSwitcher sites={sites} current={site} />
        </div>

        <div className="flex-1 overflow-y-auto px-3">{nav}</div>

        <div className="border-t border-border px-3 py-3">
          <div className="flex items-center gap-2 px-1">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs text-muted-foreground" title={email ?? undefined}>
                {email ?? "ผู้ใช้"}
              </p>
            </div>
            <ThemeToggle />
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
                aria-label="ออกจากระบบ"
                title="ออกจากระบบ"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* Topbar — มือถือ */}
      <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-surface px-4 lg:hidden">
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-surface-muted"
          aria-label="เปิดเมนู"
        >
          <Menu className="h-5 w-5" />
        </button>
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-white">
          <HardHat className="h-4 w-4" />
        </span>
        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{site.name}</p>
        <ThemeToggle />
      </header>

      {/* Drawer — มือถือ */}
      {menuOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-slate-900/50"
            onClick={() => setMenuOpen(false)}
            aria-hidden
          />
          <div className="relative flex h-full w-72 max-w-[85vw] flex-col border-r border-border bg-surface">
            <div className="flex items-center justify-between px-4 py-4">
              <p className="text-sm font-semibold text-foreground">เมนู</p>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-surface-muted"
                aria-label="ปิดเมนู"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="px-3 pb-3">
              <SiteSwitcher sites={sites} current={site} />
            </div>
            <div className="flex-1 overflow-y-auto px-3">{nav}</div>
            <div className="border-t border-border px-4 py-3">
              <p className="truncate text-xs text-muted-foreground">{email ?? "ผู้ใช้"}</p>
              <form action="/auth/signout" method="post" className="mt-2">
                <button
                  type="submit"
                  className="flex w-full items-center gap-2 rounded-lg px-1 py-2 text-sm text-muted-foreground hover:text-foreground"
                >
                  <LogOut className="h-4 w-4" />
                  ออกจากระบบ
                </button>
              </form>
            </div>
          </div>
        </div>
      ) : null}

      <main className="min-w-0 flex-1 pt-14 lg:pl-64 lg:pt-0">
        <div className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">{children}</div>
      </main>
    </div>
  );
}
