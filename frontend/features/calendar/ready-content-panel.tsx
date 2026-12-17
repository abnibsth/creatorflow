"use client";

import Link from "next/link";
import { useState, type DragEvent } from "react";

import {
  CalendarClockIcon,
  ClapperboardIcon,
  ClockIcon,
  GripVerticalIcon,
  XIcon,
} from "@/components/ui/icons";
import { getAssetFileUrl } from "@/lib/api/client";
import type { ContentItem } from "@/lib/api/types";
import {
  CONTENT_FORMAT_LABELS,
  PLATFORM_LABELS,
} from "@/lib/production-meta";
import {
  DND_CONTENT_PREFIX,
  formatScriptDuration,
} from "./calendar-utils";
import { PlatformGlyph } from "./platform-badge";

interface ReadyContentPanelProps {
  workspaceId: string;
  canEdit: boolean;
  items: ContentItem[];
  onSelectContentToSchedule: (content: ContentItem) => void;
  onClose?: () => void;
}

export function ReadyContentPanel({
  workspaceId,
  canEdit,
  items,
  onSelectContentToSchedule,
  onClose,
}: ReadyContentPanelProps) {
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});
  const [draggingId, setDraggingId] = useState<string | null>(null);

  // Strictly only show eligible production items (ready or completed, never archived)
  const eligibleItems = items.filter(
    (item) =>
      item.archived_at === null &&
      (item.stage === "ready" || item.stage === "completed"),
  );

  const handleDragStart = (
    event: DragEvent<HTMLLIElement>,
    item: ContentItem,
  ) => {
    if (!canEdit) {
      event.preventDefault();
      return;
    }
    setDraggingId(item.id);
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("text/plain", `${DND_CONTENT_PREFIX}${item.id}`);
  };

  return (
    <aside
      aria-label="Konten siap dijadwalkan"
      className="flex h-full flex-col rounded-[12px] border border-border bg-surface"
    >
      <div className="flex items-start justify-between gap-2 border-b border-border px-4 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-semibold text-ink">
              Siap dijadwalkan
            </h2>
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-canvas px-1.5 text-xs font-medium text-muted ring-1 ring-border tabular-nums">
              {eligibleItems.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted">
            {canEdit
              ? "Seret ke tanggal kalender atau klik Jadwalkan."
              : "Konten berstatus Siap atau Terbit yang dapat dijadwalkan."}
          </p>
        </div>

        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel konten siap"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] text-muted transition-colors hover:bg-canvas hover:text-ink cursor-pointer"
          >
            <XIcon className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {eligibleItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[9px] border border-border bg-canvas/55 px-4 py-6 text-center">
            <ClapperboardIcon className="h-5 w-5 text-muted" />
            <p className="mt-2 text-sm font-medium text-ink">
              Belum ada konten berstatus Siap
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Pindahkan konten ke tahap Siap di papan Produksi agar bisa dijadwalkan ke kalender.
            </p>
            <Link
              href={`/app/${workspaceId}/content`}
              className="mt-3 inline-flex h-8 items-center rounded-[8px] border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-canvas"
            >
              Buka Produksi
            </Link>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {eligibleItems.map((item) => {
              const durationLabel = formatScriptDuration(
                item.script_duration_seconds,
              );
              const showThumb =
                Boolean(item.thumbnail_asset_id) && !brokenThumbs[item.id];
              const isCompleted = item.stage === "completed";

              return (
                <li
                  key={item.id}
                  draggable={canEdit}
                  onDragStart={(e) => handleDragStart(e, item)}
                  onDragEnd={() => setDraggingId(null)}
                  className={`group rounded-[10px] border border-border bg-canvas/35 p-3 transition-all hover:border-ink/20 hover:bg-surface ${
                    draggingId === item.id ? "opacity-45" : ""
                  } ${canEdit ? "cursor-grab active:cursor-grabbing" : ""}`}
                >
                  <div className="flex items-start gap-2.5">
                    {showThumb && item.thumbnail_asset_id ? (
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-[7px] border border-border bg-canvas">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={getAssetFileUrl(
                            workspaceId,
                            item.thumbnail_asset_id,
                          )}
                          alt={item.title}
                          loading="lazy"
                          onError={() =>
                            setBrokenThumbs((prev) => ({
                              ...prev,
                              [item.id]: true,
                            }))
                          }
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ) : null}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-1.5">
                        <Link
                          href={`/app/${workspaceId}/content/${item.id}`}
                          className="line-clamp-2 text-[13px] font-semibold leading-snug text-ink hover:text-app-accent"
                        >
                          {item.title}
                        </Link>
                        {canEdit ? (
                          <GripVerticalIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted/45 group-hover:text-muted" />
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
                        <span>
                          {CONTENT_FORMAT_LABELS[item.format] ?? item.format}
                        </span>
                        {durationLabel ? (
                          <span className="inline-flex items-center gap-0.5 tabular-nums">
                            <ClockIcon className="h-3 w-3" />
                            <span>{durationLabel}</span>
                          </span>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            isCompleted
                              ? "border border-border bg-surface text-muted"
                              : "border border-success/25 bg-success/10 text-success"
                          }`}
                        >
                          {isCompleted ? "Terbit · Cross-post" : "Siap dijadwalkan"}
                        </span>

                        {(item.platforms ?? []).map((platform) => (
                          <span
                            key={platform}
                            title={PLATFORM_LABELS[platform]}
                            className="inline-flex h-5 w-5 items-center justify-center rounded-[5px] border border-border bg-surface text-muted"
                          >
                            <PlatformGlyph platform={platform} className="h-3 w-3" />
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {canEdit ? (
                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border/70 pt-2">
                      <Link
                        href={`/app/${workspaceId}/content/${item.id}?tab=script`}
                        className="text-[11px] font-medium text-muted hover:text-ink"
                      >
                        Naskah
                      </Link>
                      <button
                        type="button"
                        onClick={() => onSelectContentToSchedule(item)}
                        className="inline-flex h-7 items-center gap-1 rounded-[7px] bg-app-accent/10 px-2.5 text-xs font-medium text-app-accent transition-colors hover:bg-app-accent hover:text-white cursor-pointer"
                      >
                        <CalendarClockIcon className="h-3.5 w-3.5" />
                        <span>Jadwalkan</span>
                      </button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
