import type { ReactNode } from "react";
import type { Metadata } from "next";
import { PrintTrigger } from "@/components/print-trigger";

export const metadata: Metadata = { title: "พิมพ์รายงาน" };

export default function PrintLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-6 print:max-w-none print:px-0 print:py-0">
      <PrintTrigger />
      {children}
    </div>
  );
}
