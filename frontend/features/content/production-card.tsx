"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type DragEvent } from "react";

import {
  ArchiveIcon,
  ArrowDownIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  CalendarIcon,
  FileTextIcon,
  ListChecksIcon,
  Maximize2Icon,
  MoreHorizontalIcon,
  PaperclipIcon,
  RotateCcwIcon,
} from "@/components/ui/icons";
import { getAssetFileUrl } from "@/lib/api/client";
import type { ContentItem, ContentStage } from "@/lib/api/types";
import {
  CONTENT_STAGE_LABELS,
  IDEA_CATEGORY_LABELS,
  PLATFORM_OPTIONS,
  formatIdeaDateInTimezone,
  getAllowedTransitionTargets,
  getNextForwardStage,
} from "@/lib/production-meta";
import type { DrawerTab } from "./content-detail-drawer";
import {
  contentPriorityMeta,
  isContentDeadlineOverdue,
} from "./production-preferences";

const PLATFORM_SHORT_MAP: Record<string, string> = Object.fromEntries(
  PLATFORM_OPTIONS.map((p) => [p.value, p.shortLabel]),
);

interface ProductionCardProps {
  item: ContentItem;
  index: number;
  columnLength: number;
  workspaceId: string;
  timezone: string;
  canEdit: boolean;
  busy: boolean;
  nowMs: number;
  isDragging: boolean;
  isDropTargetBefore: boolean;
  onOpenDrawer: (item: ContentItem, tab?: DrawerTab) => void;
  onTransition: (item: ContentItem, targetStage: ContentStage) => void;
  onReorderStep: (item: ContentItem, targetIndex: number) => void;
  onReopen: (item: ContentItem) => void;
  onArchiveToggle: (item: ContentItem) => void;
  onDragStart: (event: DragEvent<HTMLLIElement>, item: ContentItem) => void;
  onDragOver: (event: DragEvent<HTMLLIElement>, item: ContentItem, index: number) => void;
  onDrop: (event: DragEvent<HTMLLIElement>, targetStage: ContentStage, index: number) => void;
  onDragEnd: () => void;
}

export function ProductionCard({
  item,
  index,
  columnLength,
  workspaceId,
  timezone,
  canEdit,
  busy,
  nowMs,
  isDragging,
  isDropTargetBefore,
  onOpenDrawer,
  onTransition,
  onReorderStep,
  onReopen,
  onArchiveToggle,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: ProductionCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [thumbBroken, setThumbBroken] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const isArchived = item.archived_at !== null;
  const overdue = isContentDeadlineOverdue(item, nowMs);
  const priority = contentPriorityMeta(item.priority);
  const categoryLabel =
    IDEA_CATEGORY_LABELS[item.category ?? "umum"] ?? "Umum";
  const nextStage = getNextForwardStage(item.stage);
  const allowedTargets = getAllowedTransitionTargets(item.stage).filter(
    (stage) => stage !== nextStage,
  );
  const assetsCount = item.assets_count ?? 0;
  const hasChecklist = item.checklist_total > 0;
  const checklistPct = hasChecklist
    ? Math.round((item.checklist_done / item.checklist_total) * 100)
    : 0;
  const canDrag = canEdit && !isArchived && !busy;

  return (
    <li
      draggable={canDrag}
      onDragStart={(e) => onDragStart(e, item)}
      onDragOver={(e) => onDragOver(e, item, index)}
      onDrop={(e) => onDrop(e, item.stage, index)}
      onDragEnd={onDragEnd}
      className={`group relative rounded-[10px] border bg-surface p-3 transition-all ${
        isDropTargetBefore
          ? "border-t-2 border-t-app-accent border-border"
          : "border-border hover:border-ink/20"
      } ${isDragging ? "opacity-45" : ""} ${
        canDrag ? "cursor-grab active:cursor-grabbing" : ""
      }`}
    >
      {/* Real image thumbnail ONLY when an actual image asset is attached */}
      {item.thumbnail_asset_id && !thumbBroken ? (
        <button
          type="button"
          onClick={() => onOpenDrawer(item, "summary")}
          className="mb-2.5 block w-full overflow-hidden rounded-[7px] border border-border/70 bg-canvas cursor-pointer"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={getAssetFileUrl(workspaceId, item.thumbnail_asset_id)}
            alt={item.title}
            loading="lazy"
            onError={() => setThumbBroken(true)}
            className="h-28 w-full object-cover"
          />
        </button>
      ) : null}

      {/* Top row: Title + Context Menu */}
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => onOpenDrawer(item, "summary")}
          className="min-w-0 flex-1 text-left text-[14px] font-semibold leading-snug text-ink transition-colors hover:text-app-accent cursor-pointer"
        >
          <span className="line-clamp-2">{item.title}</span>
        </button>

        <div ref={menuRef} className="relative shrink-0">
          <button
            type="button"
            disabled={busy}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={`Menu aksi untuk ${item.title}`}
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((prev) => !prev);
            }}
            className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-muted transition-colors hover:bg-canvas hover:text-ink cursor-pointer disabled:opacity-50"
          >
            <MoreHorizontalIcon className="h-4 w-4" />
          </button>

          {menuOpen ? (
            <div
              role="menu"
              aria-label={`Aksi ${item.title}`}
              className="absolute right-0 z-30 mt-1 w-52 overflow-hidden rounded-[10px] border border-border bg-surface py-1 text-[13px] shadow-lg"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenDrawer(item, "summary");
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-ink hover:bg-canvas cursor-pointer"
              >
                <Maximize2Icon className="h-3.5 w-3.5 text-muted" />
                <span>Buka detail</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenDrawer(item, "script");
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-ink hover:bg-canvas cursor-pointer"
              >
                <FileTextIcon className="h-3.5 w-3.5 text-muted" />
                <span>Buka naskah</span>
              </button>

              <Link
                href={`/app/${workspaceId}/content/${item.id}`}
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-muted hover:bg-canvas hover:text-ink"
              >
                <ArrowRightIcon className="h-3.5 w-3.5" />
                <span>Buka layar penuh</span>
              </Link>

              {canEdit && !isArchived ? (
                <>
                  <div className="my-1 border-t border-border" />

                  {nextStage ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onTransition(item, nextStage);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left font-medium text-app-accent hover:bg-app-accent/[0.06] cursor-pointer"
                    >
                      <ArrowRightIcon className="h-3.5 w-3.5" />
                      <span>Lanjut ke {CONTENT_STAGE_LABELS[nextStage]}</span>
                    </button>
                  ) : null}

                  {allowedTargets.map((stage) => (
                    <button
                      key={stage}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onTransition(item, stage);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-ink hover:bg-canvas cursor-pointer"
                    >
                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-muted/60" />
                      <span>Pindah ke {CONTENT_STAGE_LABELS[stage]}</span>
                    </button>
                  ))}

                  {item.stage === "completed" ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onReopen(item);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left font-medium text-ink hover:bg-canvas cursor-pointer"
                    >
                      <RotateCcwIcon className="h-3.5 w-3.5 text-muted" />
                      <span>Buka kembali ke Siap</span>
                    </button>
                  ) : null}

                  {columnLength > 1 ? (
                    <>
                      <div className="my-1 border-t border-border" />
                      {index > 0 ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            onReorderStep(item, index - 1);
                          }}
                          className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-ink hover:bg-canvas cursor-pointer"
                        >
                          <ArrowUpIcon className="h-3.5 w-3.5 text-muted" />
                          <span>Naikkan urutan</span>
                        </button>
                      ) : null}
                      {index < columnLength - 1 ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            onReorderStep(item, index + 1);
                          }}
                          className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-ink hover:bg-canvas cursor-pointer"
                        >
                          <ArrowDownIcon className="h-3.5 w-3.5 text-muted" />
                          <span>Turunkan urutan</span>
                        </button>
                      ) : null}
                    </>
                  ) : null}
                </>
              ) : null}

              {canEdit ? (
                <>
                  <div className="my-1 border-t border-border" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onArchiveToggle(item);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-muted hover:bg-canvas hover:text-ink cursor-pointer"
                  >
                    {isArchived ? (
                      <>
                        <RotateCcwIcon className="h-3.5 w-3.5" />
                        <span>Pulihkan</span>
                      </>
                    ) : (
                      <>
                        <ArchiveIcon className="h-3.5 w-3.5" />
                        <span>Arsipkan</span>
                      </>
                    )}
                  </button>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {/* Platform + Category + Tags */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
        {isArchived ? (
          <span className="rounded-[5px] bg-warning/15 px-1.5 py-0.5 font-medium text-warning">
            Arsip
          </span>
        ) : null}

        {(item.platforms ?? []).map((platform) => (
          <span
            key={platform}
            className="rounded-[5px] border border-border bg-canvas px-1.5 py-0.5 font-medium text-ink/85"
          >
            {PLATFORM_SHORT_MAP[platform] ?? platform}
          </span>
        ))}

        {item.category && item.category !== "umum" ? (
          <span className="rounded-[5px] bg-canvas px-1.5 py-0.5 text-muted">
            {categoryLabel}
          </span>
        ) : null}

        {(item.tags ?? []).slice(0, 2).map((tag) => (
          <span key={tag} className="text-muted">
            #{tag}
          </span>
        ))}
      </div>

      {/* Checklist mini-bar (only rendered when tasks exist) */}
      {hasChecklist ? (
        <div className="mt-2.5 space-y-1">
          <div className="h-1 w-full overflow-hidden rounded-full bg-canvas">
            {checklistPct > 0 ? (
              <div
                className={`h-full rounded-full ${
                  checklistPct === 100 ? "bg-success" : "bg-app-accent"
                }`}
                style={{ width: `${checklistPct}%` }}
              />
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Compact Meta Footer: Priority, Deadline, Checklist, Attachments */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2 text-[11px] text-muted tabular-nums">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className={`inline-flex items-center gap-1 font-medium ${priority.textClass}`}>
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${priority.dotClass}`}
            />
            <span>{priority.label}</span>
          </span>

          {item.due_at ? (
            <span
              className={`inline-flex items-center gap-1 ${
                overdue ? "font-medium text-warning" : "text-muted"
              }`}
              title={overdue ? "Melewati tenggat produksi" : "Tenggat produksi"}
            >
              <CalendarIcon className="h-3 w-3" />
              <span>{formatIdeaDateInTimezone(item.due_at, timezone)}</span>
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {hasChecklist ? (
            <span
              className={`inline-flex items-center gap-1 ${
                item.checklist_done === item.checklist_total
                  ? "font-medium text-success"
                  : "text-muted"
              }`}
              title="Progres checklist produksi"
            >
              <ListChecksIcon className="h-3.5 w-3.5" />
              <span>
                {item.checklist_done}/{item.checklist_total}
              </span>
            </span>
          ) : null}

          {assetsCount > 0 ? (
            <span
              className="inline-flex items-center gap-0.5 text-muted"
              title={`${assetsCount} lampiran media`}
            >
              <PaperclipIcon className="h-3 w-3" />
              <span>{assetsCount}</span>
            </span>
          ) : null}
        </div>
      </div>
    </li>
  );
}
