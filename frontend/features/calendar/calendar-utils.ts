"use client";

import type { CalendarPublicationItem } from "@/lib/api/types";

export type CalendarViewMode = "month" | "week" | "list";

export interface SimpleDate {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export const DND_PUB_PREFIX = "creatorflow:pub:";
export const DND_CONTENT_PREFIX = "creatorflow:content:";

export const WEEKDAY_LABELS = [
  "Sen",
  "Sel",
  "Rab",
  "Kam",
  "Jum",
  "Sab",
  "Min",
] as const;

export const WEEKDAY_FULL_ID = [
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
  "Minggu",
] as const;

export const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatYMD(d: SimpleDate): string {
  return `${d.year}-${pad2(d.month)}-${pad2(d.day)}`;
}

export function parseYMD(ymd: string): SimpleDate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) {
    const now = new Date();
    return {
      year: now.getUTCFullYear(),
      month: now.getUTCMonth() + 1,
      day: now.getUTCDate(),
    };
  }
  return {
    year: Number.parseInt(match[1], 10),
    month: Number.parseInt(match[2], 10),
    day: Number.parseInt(match[3], 10),
  };
}

export function addDays(d: SimpleDate, delta: number): SimpleDate {
  const dt = new Date(Date.UTC(d.year, d.month - 1, d.day + delta));
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  };
}

export function addMonths(d: SimpleDate, delta: number): SimpleDate {
  const dt = new Date(Date.UTC(d.year, d.month - 1 + delta, 1));
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: 1,
  };
}

export function weekdayIndexMonFirst(d: SimpleDate): number {
  const jsDay = new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay();
  return (jsDay + 6) % 7;
}

export function isWeekendDay(d: SimpleDate): boolean {
  const idx = weekdayIndexMonFirst(d);
  return idx === 5 || idx === 6;
}

export function buildCalendarRange(
  anchor: SimpleDate,
  mode: CalendarViewMode,
): { from: SimpleDate; to: SimpleDate; days: SimpleDate[] } {
  if (mode === "week") {
    const offset = weekdayIndexMonFirst(anchor);
    const start = addDays(anchor, -offset);
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    return { from: start, to: days[6], days };
  }

  const firstOfMonth: SimpleDate = {
    year: anchor.year,
    month: anchor.month,
    day: 1,
  };
  const daysInMonth = new Date(
    Date.UTC(anchor.year, anchor.month, 0),
  ).getUTCDate();
  const leading = weekdayIndexMonFirst(firstOfMonth);
  const totalCells = Math.ceil((leading + daysInMonth) / 7) * 7;
  const start = addDays(firstOfMonth, -leading);
  const days = Array.from({ length: totalCells }, (_, i) => addDays(start, i));
  return { from: start, to: days[days.length - 1], days };
}

export function formatRangeHeading(
  anchor: SimpleDate,
  mode: CalendarViewMode,
): string {
  if (mode === "week") {
    const { from, to } = buildCalendarRange(anchor, "week");
    if (from.month === to.month && from.year === to.year) {
      return `${from.day}–${to.day} ${MONTH_NAMES_ID[from.month - 1]} ${from.year}`;
    }
    if (from.year === to.year) {
      return `${from.day} ${MONTH_NAMES_ID[from.month - 1].slice(0, 3)} – ${to.day} ${MONTH_NAMES_ID[to.month - 1].slice(0, 3)} ${to.year}`;
    }
    return `${from.day} ${MONTH_NAMES_ID[from.month - 1].slice(0, 3)} ${from.year} – ${to.day} ${MONTH_NAMES_ID[to.month - 1].slice(0, 3)} ${to.year}`;
  }

  return `${MONTH_NAMES_ID[anchor.month - 1]} ${anchor.year}`;
}

export function formatFullDayLabel(d: SimpleDate): string {
  const weekday = WEEKDAY_FULL_ID[weekdayIndexMonFirst(d)] ?? "";
  return `${weekday}, ${d.day} ${MONTH_NAMES_ID[d.month - 1]} ${d.year}`;
}

export function itemTimestamp(item: CalendarPublicationItem): string | null {
  return item.status === "published"
    ? (item.published_at ?? item.scheduled_at)
    : item.scheduled_at;
}

export function formatScriptDuration(seconds: number | undefined): string | null {
  if (!seconds || seconds <= 0) {
    return null;
  }
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  if (mins === 0) {
    return `${rem} dtk`;
  }
  return rem === 0 ? `${mins} mnt` : `${mins}m ${rem}d`;
}

export function isSafeHttpUrl(url: string | null | undefined): url is string {
  if (!url) {
    return false;
  }
  return /^https?:\/\/\S+$/i.test(url.trim());
}

// Per-user calendar view preference (month | week | list)
const CALENDAR_VIEW_EVENT = "creatorflow:calendar-view-change";
const READY_PANEL_EVENT = "creatorflow:calendar-ready-panel-change";

export function calendarViewStorageKey(userId: string): string {
  return `creatorflow:calendar-view:${userId || "anon"}`;
}

export function subscribeCalendarView(
  key: string,
  callback: () => void,
): () => void {
  if (typeof window === "undefined") {
    return () => undefined;
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === key) {
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CALENDAR_VIEW_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CALENDAR_VIEW_EVENT, callback);
  };
}

export function readCalendarView(key: string): CalendarViewMode {
  if (typeof window === "undefined") {
    return "month";
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === "week" || raw === "list") {
      return raw;
    }
    return "month";
  } catch {
    return "month";
  }
}

export function writeCalendarView(key: string, mode: CalendarViewMode): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(key, mode);
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
  window.dispatchEvent(new Event(CALENDAR_VIEW_EVENT));
}

export function getServerCalendarView(): CalendarViewMode {
  return "month";
}

// Per-user ready-to-schedule right panel open/collapsed preference
export function readyPanelStorageKey(userId: string): string {
  return `creatorflow:calendar-ready-panel:${userId || "anon"}`;
}

export function subscribeReadyPanel(
  key: string,
  callback: () => void,
): () => void {
  if (typeof window === "undefined") {
    return () => undefined;
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === key) {
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(READY_PANEL_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(READY_PANEL_EVENT, callback);
  };
}

export function readReadyPanelOpen(key: string): boolean {
  if (typeof window === "undefined") {
    return true;
  }
  try {
    return window.localStorage.getItem(key) !== "0";
  } catch {
    return true;
  }
}

export function writeReadyPanelOpen(key: string, open: boolean): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(key, open ? "1" : "0");
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
  window.dispatchEvent(new Event(READY_PANEL_EVENT));
}

export function getServerReadyPanelOpen(): boolean {
  return true;
}
