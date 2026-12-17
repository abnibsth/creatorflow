"use client";

import type { ContentItem, ContentStage, IdeaPriority } from "@/lib/api/types";
import { IDEA_PRIORITY_LABELS } from "@/lib/production-meta";

export type ProductionViewMode = "board" | "list";

const CONTENT_VIEW_EVENT = "creatorflow:content-view-change";

export function contentViewStorageKey(userId: string): string {
  return `creatorflow:content-view:${userId || "anon"}`;
}

export function subscribeContentView(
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
  window.addEventListener(CONTENT_VIEW_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CONTENT_VIEW_EVENT, callback);
  };
}

export function readContentView(key: string): ProductionViewMode {
  if (typeof window === "undefined") {
    return "board";
  }
  try {
    return window.localStorage.getItem(key) === "list" ? "list" : "board";
  } catch {
    return "board";
  }
}

export function writeContentView(key: string, mode: ProductionViewMode): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(key, mode);
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
  window.dispatchEvent(new Event(CONTENT_VIEW_EVENT));
}

export function getServerContentView(): ProductionViewMode {
  return "board";
}

export function contentPriorityMeta(priority: IdeaPriority | undefined): {
  dotClass: string;
  textClass: string;
  label: string;
} {
  if (priority === "high") {
    return {
      dotClass: "bg-warning",
      textClass: "text-warning",
      label: IDEA_PRIORITY_LABELS.high,
    };
  }
  if (priority === "low") {
    return {
      dotClass: "bg-muted/45",
      textClass: "text-muted",
      label: IDEA_PRIORITY_LABELS.low,
    };
  }
  return {
    dotClass: "bg-app-accent",
    textClass: "text-muted",
    label: IDEA_PRIORITY_LABELS.medium,
  };
}

export function stageDotClass(stage: ContentStage): string {
  switch (stage) {
    case "draft":
      return "bg-muted/65";
    case "scripting":
      return "bg-app-accent";
    case "production":
      return "bg-warning";
    case "review":
      return "bg-sky-deep";
    case "ready":
      return "bg-success";
    case "completed":
      return "bg-success";
  }
}

export function isContentDeadlineOverdue(
  item: Pick<ContentItem, "due_at" | "stage" | "archived_at">,
  nowMs: number,
): boolean {
  if (!item.due_at || item.stage === "completed" || item.archived_at !== null) {
    return false;
  }
  const dueMs = new Date(item.due_at).getTime();
  return Number.isFinite(dueMs) && dueMs < nowMs;
}
