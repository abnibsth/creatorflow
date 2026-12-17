"use client";

export type IdeaViewMode = "grid" | "list";
export type DiscoveryPanelState = "open" | "collapsed" | "dismissed";

const VIEW_PREF_EVENT = "creatorflow:ideas-view-change";
const DISCOVERY_PREF_EVENT = "creatorflow:ideas-discovery-change";

export function ideaViewStorageKey(userId: string): string {
  return `creatorflow:ideas-view:${userId || "anon"}`;
}

export function subscribeIdeaView(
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
  window.addEventListener(VIEW_PREF_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(VIEW_PREF_EVENT, callback);
  };
}

export function readIdeaView(key: string): IdeaViewMode {
  if (typeof window === "undefined") {
    return "grid";
  }
  try {
    return window.localStorage.getItem(key) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}

export function writeIdeaView(key: string, mode: IdeaViewMode): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(key, mode);
  } catch {
    // Ignore storage write errors in restricted browsing modes.
  }
  window.dispatchEvent(new Event(VIEW_PREF_EVENT));
}

export function getServerIdeaView(): IdeaViewMode {
  return "grid";
}

export function discoveryStateStorageKey(
  userId: string,
  workspaceId: string,
): string {
  return `creatorflow:ideas-discovery:${userId || "anon"}:${workspaceId}`;
}

export function subscribeDiscoveryState(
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
  window.addEventListener(DISCOVERY_PREF_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(DISCOVERY_PREF_EVENT, callback);
  };
}

export function readDiscoveryState(key: string): DiscoveryPanelState {
  if (typeof window === "undefined") {
    return "open";
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === "collapsed" || raw === "dismissed") {
      return raw;
    }
    return "open";
  } catch {
    return "open";
  }
}

export function writeDiscoveryState(
  key: string,
  state: DiscoveryPanelState,
): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(key, state);
  } catch {
    // Ignore storage write errors in restricted browsing modes.
  }
  window.dispatchEvent(new Event(DISCOVERY_PREF_EVENT));
}

export function getServerDiscoveryState(): DiscoveryPanelState {
  return "open";
}

export function isSafeHttpUrl(url: string | null | undefined): url is string {
  if (!url) {
    return false;
  }
  return /^https?:\/\/\S+$/i.test(url.trim());
}
