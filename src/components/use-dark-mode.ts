"use client";

import * as React from "react";

/**
 * ติดตามว่าตอนนี้อยู่โหมดมืดหรือไม่ โดยอ่านจากคลาส `dark` บน <html>
 * (สคริปต์ใน layout เป็นผู้ตั้งค่าคลาสนี้ก่อนหน้าจอวาดครั้งแรก)
 *
 * ใช้ useSyncExternalStore เพราะ DOM เป็นแหล่งข้อมูลภายนอก — วิธีนี้ไม่ต้อง
 * setState ใน effect จึงไม่เกิดการ re-render ซ้อนตอนโหลดหน้า
 */
function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

function getSnapshot(): boolean {
  return document.documentElement.classList.contains("dark");
}

/** ฝั่งเซิร์ฟเวอร์ยังไม่รู้ธีมของผู้ใช้ ใช้โหมดสว่างเป็นค่าเริ่มต้น */
function getServerSnapshot(): boolean {
  return false;
}

export function useDarkMode(): boolean {
  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function setDarkMode(dark: boolean): void {
  document.documentElement.classList.toggle("dark", dark);
  try {
    localStorage.setItem("theme", dark ? "dark" : "light");
  } catch {
    // โหมดส่วนตัวของเบราว์เซอร์อาจบล็อก localStorage
  }
}
