"use client";

import { useState, type DragEvent } from "react";

import { PlusIcon } from "@/components/ui/icons";
import type { ContentItem, ContentStage } from "@/lib/api/types";
import {
  CONTENT_STAGE_LABELS,
  CONTENT_STAGE_ORDER,
  getAllowedTransitionTargets,
} from "@/lib/production-meta";
import type { DrawerTab } from "./content-detail-drawer";
import { ProductionCard } from "./production-card";
import { stageDotClass } from "./production-preferences";

interface ProductionKanbanBoardProps {
  itemsByStage: Record<ContentStage, ContentItem[]>;
  workspaceId: string;
  timezone: string;
  canEdit: boolean;
  busyIds: Record<string, boolean>;
  nowMs: number;
  activeStageFilter: ContentStage | "";
  onOpenCreate: () => void;
  onOpenDrawer: (item: ContentItem, tab?: DrawerTab) => void;
  onTransition: (
    item: ContentItem,
    targetStage: ContentStage,
    targetPosition?: number,
  ) => void;
  onReorder: (item: ContentItem, targetPosition: number) => void;
  onInvalidDrop: (message: string) => void;
  onReopen: (item: ContentItem) => void;
  onArchiveToggle: (item: ContentItem) => void;
}

export function ProductionKanbanBoard({
  itemsByStage,
  workspaceId,
  timezone,
  canEdit,
  busyIds,
  nowMs,
  activeStageFilter,
  onOpenCreate,
  onOpenDrawer,
  onTransition,
  onReorder,
  onInvalidDrop,
  onReopen,
  onArchiveToggle,
}: ProductionKanbanBoardProps) {
  const [draggedItem, setDraggedItem] = useState<ContentItem | null>(null);
  const [overStage, setOverStage] = useState<ContentStage | null>(null);
  const [overCardId, setOverCardId] = useState<string | null>(null);

  const canDropToStage = (source: ContentItem, targetStage: ContentStage): boolean => {
    if (source.archived_at !== null) {
      return false;
    }
    if (source.stage === targetStage) {
      return true;
    }
    if (targetStage === "completed" || source.stage === "completed") {
      return false;
    }
    return getAllowedTransitionTargets(source.stage).includes(targetStage);
  };

  const explainInvalidDrop = (source: ContentItem, targetStage: ContentStage): string => {
    if (targetStage === "completed") {
      return "Tahap Selesai mengikuti konfirmasi publikasi terbit pada tab Publikasi, bukan dipindah manual.";
    }
    if (source.stage === "completed") {
      return "Konten di tahap Selesai perlu dibuka kembali ke Siap sebelum dipindahkan ke tahap lain.";
    }
    return `Tidak bisa melompat langsung dari ${CONTENT_STAGE_LABELS[source.stage]} ke ${CONTENT_STAGE_LABELS[targetStage]}. Pindahkan maju satu tahap atau mundur ke tahap sebelumnya.`;
  };

  const resetDrag = () => {
    setDraggedItem(null);
    setOverStage(null);
    setOverCardId(null);
  };

  const handleDragStart = (
    event: DragEvent<HTMLLIElement>,
    item: ContentItem,
  ) => {
    if (!canEdit || item.archived_at !== null || busyIds[item.id]) {
      event.preventDefault();
      return;
    }
    setDraggedItem(item);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", item.id);
  };

  const handleColumnDragOver = (
    event: DragEvent<HTMLElement>,
    stage: ContentStage,
  ) => {
    if (!draggedItem) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = canDropToStage(draggedItem, stage)
      ? "move"
      : "none";
    if (overStage !== stage) {
      setOverStage(stage);
    }
  };

  const handleCardDragOver = (
    event: DragEvent<HTMLLIElement>,
    targetItem: ContentItem,
  ) => {
    if (!draggedItem || draggedItem.id === targetItem.id) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (overStage !== targetItem.stage) {
      setOverStage(targetItem.stage);
    }
    if (overCardId !== targetItem.id) {
      setOverCardId(targetItem.id);
    }
  };

  const commitDrop = (targetStage: ContentStage, targetIndex?: number) => {
    const source = draggedItem;
    resetDrag();

    if (!source || !canEdit) {
      return;
    }

    if (!canDropToStage(source, targetStage)) {
      onInvalidDrop(explainInvalidDrop(source, targetStage));
      return;
    }

    const columnItems = itemsByStage[targetStage] ?? [];

    if (source.stage === targetStage) {
      const currentIdx = columnItems.findIndex((row) => row.id === source.id);
      if (currentIdx < 0) {
        return;
      }
      const rawDest =
        targetIndex !== undefined ? targetIndex : columnItems.length - 1;
      const adjustedDest =
        rawDest > currentIdx ? Math.max(0, rawDest - 1) : rawDest;
      if (adjustedDest !== currentIdx) {
        onReorder(source, adjustedDest);
      }
      return;
    }

    const insertPos =
      targetIndex !== undefined ? targetIndex : columnItems.length;
    onTransition(source, targetStage, insertPos);
  };

  const handleCardDrop = (
    event: DragEvent<HTMLLIElement>,
    targetStage: ContentStage,
    index: number,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    commitDrop(targetStage, index);
  };

  const handleColumnDrop = (
    event: DragEvent<HTMLElement>,
    targetStage: ContentStage,
  ) => {
    event.preventDefault();
    commitDrop(targetStage);
  };

  return (
    <div className="w-full min-w-0">
      <div
        className="w-full overflow-x-auto pb-3"
        aria-label="Papan Kanban Produksi"
      >
        <div className="flex min-w-max items-start gap-3.5">
          {CONTENT_STAGE_ORDER.map((stage) => {
            const columnItems = itemsByStage[stage] ?? [];
            const isOver = overStage === stage;
            const isValidDrop = draggedItem
              ? canDropToStage(draggedItem, stage)
              : false;
            const isDimmedByFilter =
              activeStageFilter !== "" && activeStageFilter !== stage;

            return (
              <section
                key={stage}
                aria-label={`Kolom ${CONTENT_STAGE_LABELS[stage]} (${columnItems.length})`}
                onDragOver={(e) => handleColumnDragOver(e, stage)}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    if (overStage === stage) {
                      setOverStage(null);
                      setOverCardId(null);
                    }
                  }
                }}
                onDrop={(e) => handleColumnDrop(e, stage)}
                className={`flex w-[276px] sm:w-[288px] shrink-0 flex-col rounded-[12px] border p-2.5 transition-colors ${
                  isOver && isValidDrop
                    ? "border-app-accent bg-app-accent/[0.05]"
                    : isOver && draggedItem && !isValidDrop
                      ? "border-warning/50 bg-warning/[0.04]"
                      : "border-border bg-canvas/80"
                } ${isDimmedByFilter ? "opacity-55" : ""}`}
              >
                {/* Column Header */}
                <div className="mb-2.5 flex items-center justify-between gap-2 px-1 pt-0.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 shrink-0 rounded-full ${stageDotClass(stage)}`}
                    />
                    <h2 className="truncate text-[14px] font-semibold text-ink">
                      {CONTENT_STAGE_LABELS[stage]}
                    </h2>
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-surface px-1.5 text-xs font-medium text-muted ring-1 ring-border tabular-nums">
                      {columnItems.length}
                    </span>
                  </div>

                  {stage === "draft" && canEdit ? (
                    <button
                      type="button"
                      onClick={onOpenCreate}
                      aria-label="Tambah konten baru ke Draft"
                      title="Tambah konten baru"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] text-muted transition-colors hover:bg-surface hover:text-ink cursor-pointer"
                    >
                      <PlusIcon className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>

                {stage === "completed" ? (
                  <p className="mb-2 px-1 text-[11px] leading-snug text-muted">
                    Terisi otomatis saat publikasi dikonfirmasi terbit.
                  </p>
                ) : null}

                {/* Cards or Compact Empty Column State */}
                {columnItems.length === 0 ? (
                  <div
                    className={`flex flex-col items-center justify-center gap-2 rounded-[9px] border px-3 py-5 text-center transition-colors ${
                      isOver && isValidDrop
                        ? "border-app-accent/60 bg-app-accent/[0.06] text-app-accent"
                        : "border-border/70 bg-surface/60 text-muted"
                    }`}
                  >
                    <p className="text-xs">
                      {isOver && isValidDrop
                        ? `Lepas di ${CONTENT_STAGE_LABELS[stage]}`
                        : "Belum ada konten"}
                    </p>
                    {stage === "draft" && canEdit && !draggedItem ? (
                      <button
                        type="button"
                        onClick={onOpenCreate}
                        className="inline-flex items-center gap-1 rounded-[7px] border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:border-app-accent/50 hover:text-app-accent cursor-pointer"
                      >
                        <PlusIcon className="h-3.5 w-3.5" />
                        <span>Konten baru</span>
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <ul className="space-y-2.5">
                    {columnItems.map((item, idx) => (
                      <ProductionCard
                        key={item.id}
                        item={item}
                        index={idx}
                        columnLength={columnItems.length}
                        workspaceId={workspaceId}
                        timezone={timezone}
                        canEdit={canEdit}
                        busy={Boolean(busyIds[item.id])}
                        nowMs={nowMs}
                        isDragging={draggedItem?.id === item.id}
                        isDropTargetBefore={
                          overCardId === item.id &&
                          draggedItem !== null &&
                          draggedItem.id !== item.id &&
                          isValidDrop
                        }
                        onOpenDrawer={onOpenDrawer}
                        onTransition={(target, nextStage) =>
                          onTransition(target, nextStage)
                        }
                        onReorderStep={(target, destIdx) =>
                          onReorder(target, destIdx)
                        }
                        onReopen={onReopen}
                        onArchiveToggle={onArchiveToggle}
                        onDragStart={handleDragStart}
                        onDragOver={(e, cardItem) =>
                          handleCardDragOver(e, cardItem)
                        }
                        onDrop={handleCardDrop}
                        onDragEnd={resetDrag}
                      />
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
