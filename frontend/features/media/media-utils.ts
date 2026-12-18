"use client";

import { useCallback, useSyncExternalStore } from "react";

import type { AssetKind, MediaFolderItem } from "@/lib/api/types";

export const MEDIA_ACCEPT_ATTR =
  "image/jpeg,image/png,image/webp,image/gif,audio/mpeg,audio/wav,audio/mp4,audio/aac,audio/ogg,audio/webm,audio/flac,video/mp4,video/webm,video/quicktime";

export const ALLOWED_MEDIA_FORMATS_LABEL =
  "JPG, PNG, WebP, GIF, MP3, WAV, M4A, AAC, OGG, FLAC, MP4, WebM, MOV";

export const ASSET_KIND_LABELS: Record<string, string> = {
  image: "Gambar",
  video: "Video",
  audio: "Audio",
};

export type MediaViewMode = "grid" | "list";

const VIEW_PREF_EVENT = "creatorflow:media-view-change";

function viewPrefKey(userId: string): string {
  return `creatorflow.media.view.${userId}`;
}

export function useMediaViewPreference(
  userId: string,
): [MediaViewMode, (next: MediaViewMode) => void] {
  const subscribe = useCallback((callback: () => void) => {
    if (typeof window === "undefined") {
      return () => {};
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === viewPrefKey(userId)) {
        callback();
      }
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(VIEW_PREF_EVENT, callback);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(VIEW_PREF_EVENT, callback);
    };
  }, [userId]);

  const getSnapshot = useCallback((): MediaViewMode => {
    if (typeof window === "undefined") {
      return "grid";
    }
    try {
      const stored = window.localStorage.getItem(viewPrefKey(userId));
      return stored === "list" ? "list" : "grid";
    } catch {
      return "grid";
    }
  }, [userId]);

  const viewMode = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => "grid" as MediaViewMode,
  );

  const setViewMode = useCallback(
    (next: MediaViewMode) => {
      if (typeof window === "undefined") {
        return;
      }
      try {
        window.localStorage.setItem(viewPrefKey(userId), next);
      } catch {
        // Ignore storage write errors in restricted browsing modes.
      }
      window.dispatchEvent(new Event(VIEW_PREF_EVENT));
    },
    [userId],
  );

  return [viewMode, setViewMode];
}

export function formatMediaDuration(
  seconds: number | null | undefined,
): string | null {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) {
    return null;
  }
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function getFileExtensionLabel(filename: string, mime: string): string {
  const dotIdx = filename.lastIndexOf(".");
  if (dotIdx > 0 && dotIdx < filename.length - 1) {
    const ext = filename.slice(dotIdx + 1).trim().toUpperCase();
    if (ext.length <= 5 && /^[A-Z0-9]+$/.test(ext)) {
      return ext;
    }
  }
  const sub = mime.split("/")[1]?.split(";")[0]?.trim().toUpperCase();
  if (!sub) return "FILE";
  if (sub === "MPEG") return "MP3";
  if (sub === "QUICKTIME") return "MOV";
  if (sub === "X-M4A") return "M4A";
  if (sub === "X-WAV") return "WAV";
  return sub.slice(0, 5);
}

export function inferLocalAssetKind(file: File): AssetKind {
  if (file.type.startsWith("image/")) return "image";
  if (file.type.startsWith("video/")) return "video";
  if (file.type.startsWith("audio/")) return "audio";
  const lower = file.name.toLowerCase();
  if (/\.(jpg|jpeg|png|webp|gif)$/.test(lower)) return "image";
  if (/\.(mp4|webm|mov)$/.test(lower)) return "video";
  if (/\.(mp3|wav|m4a|aac|ogg|flac|weba)$/.test(lower)) return "audio";
  return "";
}

export interface ProbedMediaMetadata {
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
}

export function probeLocalMediaMetadata(file: File): Promise<ProbedMediaMetadata> {
  if (typeof window === "undefined") {
    return Promise.resolve({ width: null, height: null, durationSeconds: null });
  }

  const kind = inferLocalAssetKind(file);
  if (!kind) {
    return Promise.resolve({ width: null, height: null, durationSeconds: null });
  }

  const objectUrl = URL.createObjectURL(file);

  return new Promise<ProbedMediaMetadata>((resolve) => {
    let settled = false;
    const finish = (meta: ProbedMediaMetadata) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      URL.revokeObjectURL(objectUrl);
      resolve(meta);
    };

    const timer = window.setTimeout(() => {
      finish({ width: null, height: null, durationSeconds: null });
    }, 2500);

    if (kind === "image") {
      const img = new window.Image();
      img.onload = () => {
        finish({
          width: img.naturalWidth > 0 ? img.naturalWidth : null,
          height: img.naturalHeight > 0 ? img.naturalHeight : null,
          durationSeconds: null,
        });
      };
      img.onerror = () => {
        finish({ width: null, height: null, durationSeconds: null });
      };
      img.src = objectUrl;
      return;
    }

    const el = document.createElement(kind === "video" ? "video" : "audio");
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      const duration =
        Number.isFinite(el.duration) && el.duration >= 0
          ? Math.round(el.duration)
          : null;
      const width =
        kind === "video" && (el as HTMLVideoElement).videoWidth > 0
          ? (el as HTMLVideoElement).videoWidth
          : null;
      const height =
        kind === "video" && (el as HTMLVideoElement).videoHeight > 0
          ? (el as HTMLVideoElement).videoHeight
          : null;
      finish({ width, height, durationSeconds: duration });
    };
    el.onerror = () => {
      finish({ width: null, height: null, durationSeconds: null });
    };
    el.src = objectUrl;
  });
}

export function buildFolderBreadcrumbs(
  folders: MediaFolderItem[],
  currentFolderId: string | null,
): MediaFolderItem[] {
  if (!currentFolderId) return [];
  const byId = new Map(folders.map((f) => [f.id, f]));
  const chain: MediaFolderItem[] = [];
  const visited = new Set<string>();
  let cursor: string | null = currentFolderId;

  while (cursor && !visited.has(cursor) && chain.length < 32) {
    const folder = byId.get(cursor);
    if (!folder) break;
    visited.add(cursor);
    chain.unshift(folder);
    cursor = folder.parent_id;
  }

  return chain;
}

export interface FolderSelectOption {
  value: string;
  label: string;
}

export function buildFolderSelectOptions(
  folders: MediaFolderItem[],
  excludeFolderId?: string | null,
): FolderSelectOption[] {
  const byParent = new Map<string | null, MediaFolderItem[]>();
  for (const folder of folders) {
    const key = folder.parent_id ?? null;
    const list = byParent.get(key) ?? [];
    list.push(folder);
    byParent.set(key, list);
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name, "id"));
  }

  const options: FolderSelectOption[] = [];
  const visited = new Set<string>();

  const walk = (parentId: string | null, prefix: string) => {
    const children = byParent.get(parentId) ?? [];
    for (const child of children) {
      if (visited.has(child.id)) continue;
      if (excludeFolderId && child.id === excludeFolderId) continue;
      visited.add(child.id);
      const label = prefix ? `${prefix} / ${child.name}` : child.name;
      options.push({ value: child.id, label });
      walk(child.id, label);
    }
  };

  walk(null, "");
  return options;
}
