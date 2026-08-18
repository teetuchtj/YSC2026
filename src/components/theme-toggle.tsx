"use client";

import { Moon, Sun } from "lucide-react";
import { setDarkMode, useDarkMode } from "./use-dark-mode";

export function ThemeToggle() {
  const dark = useDarkMode();

  return (
    <button
      type="button"
      onClick={() => setDarkMode(!dark)}
      className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
      aria-label={dark ? "เปลี่ยนเป็นโหมดสว่าง" : "เปลี่ยนเป็นโหมดมืด"}
      title={dark ? "โหมดสว่าง" : "โหมดมืด"}
    >
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
