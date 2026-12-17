"use client";

import { Button } from "@/components/ui/button";
import {
  ArchiveIcon,
  CalendarIcon,
  ClapperboardIcon,
  FileTextIcon,
  ListChecksIcon,
  PaperclipIcon,
  PlusIcon,
  RotateCcwIcon,
} from "@/components/ui/icons";
import { StatusBadge } from "@/components/ui/status-badge";
import { getAssetFileUrl } from "@/lib/api/client";
import type { ContentItem, ContentStage } from "@/lib/api/types";
import {
  CONTENT_FORMAT_LABELS,
  CONTENT_STAGE_LABELS,
  CONTENT_STAGE_TONES,
  IDEA_CATEGORY_LABELS,
  PLATFORM_OPTIONS,
  formatDateTimeInTimezone,
  formatIdeaDateInTimezone,
  getAllowedTransitionTargets,
} from "@/lib/production-meta";
import type { DrawerTab } from "./content-detail-drawer";
import {
  contentPriorityMeta,
  isContentDeadlineOverdue,
} from "./production-preferences";

const PLATFORM_SHORT_MAP: Record<string, string> = Object.fromEntries(
  PLATFORM_OPTIONS.map((p) => [p.value, p.shortLabel]),
);

interface ProductionListViewProps {
  items: ContentItem[];
  workspaceId: string;
  timezone: string;
  canEdit: boolean;
  busyIds: Record<string, boolean>;
  nowMs: number;
  hasActiveFilter: boolean;
  onResetFilters: () => void;
  onOpenCreate: () => void;
  onOpenDrawer: (item: ContentItem, tab?: DrawerTab) => void;
  onTransition: (item: ContentItem, targetStage: ContentStage) => void;
  onReopen: (item: ContentItem) => void;
  onArchiveToggle: (item: ContentItem) => void;
}

export function ProductionListView({
  items,
  workspaceId,
  timezone,
  canEdit,
  busyIds,
  nowMs,
  hasActiveFilter,
  onResetFilters,
  onOpenCreate,
  onOpenDrawer,
  onTransition,
  onReopen,
  onArchiveToggle,
}: ProductionListViewProps) {
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-[10px] border border-border bg-surface px-5 py-8 text-center">
        <ClapperboardIcon className="h-6 w-6 text-muted" />
        <h2 className="mt-2.5 text-[15px] font-semibold text-ink">
          {hasActiveFilter
            ? "Tidak ada konten yang cocok"
            : "Belum ada konten di daftar produksi"}
        </h2>
        <p className="mt-1 max-w-md text-sm text-muted">
          {hasActiveFilter
            ? "Coba ubah pencarian atau filter platform, tahap, prioritas, dan tenggat."
            : "Buat konten baru dari nol atau tarik ide siap garap dari Kotak Ide."}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {hasActiveFilter ? (
            <Button variant="secondary" size="sm" onClick={onResetFilters}>
              Reset filter
            </Button>
          ) : canEdit ? (
            <Button variant="primary" size="sm" onClick={onOpenCreate}>
              <PlusIcon className="h-4 w-4" />
              <span>Konten baru</span>
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-[10px] border border-border bg-surface">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border bg-canvas/80 text-xs font-medium text-muted">
              <th className="px-4 py-2.5 font-medium">Judul</th>
              <th className="px-3 py-2.5 font-medium">Platform</th>
              <th className="px-3 py-2.5 font-medium">Status</th>
              <th className="px-3 py-2.5 font-medium">Prioritas</th>
              <th className="px-3 py-2.5 font-medium">Checklist</th>
              <th className="px-3 py-2.5 font-medium">Tenggat</th>
              <th className="px-3 py-2.5 font-medium">Diperbarui</th>
              <th className="px-4 py-2.5 text-right font-medium">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {items.map((item) => {
              const isBusy = Boolean(busyIds[item.id]);
              const isArchived = item.archived_at !== null;
              const overdue = isContentDeadlineOverdue(item, nowMs);
              const priority = contentPriorityMeta(item.priority);
              const allowedTargets = getAllowedTransitionTargets(item.stage);
              const hasChecklist = item.checklist_total > 0;
              const checklistPct = hasChecklist
                ? Math.round((item.checklist_done / item.checklist_total) * 100)
                : 0;
              const assetsCount = item.assets_count ?? 0;

              return (
                <tr
                  key={item.id}
                  className="transition-colors hover:bg-canvas/60"
                >
                  {/* Title + optional real micro-thumbnail */}
                  <td className="px-4 py-3 align-middle">
                    <div className="flex items-center gap-3">
                      {item.thumbnail_asset_id ? (
                        <button
                          type="button"
                          onClick={() => onOpenDrawer(item, "summary")}
                          className="h-9 w-12 shrink-0 overflow-hidden rounded-[6px] border border-border bg-canvas cursor-pointer"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={getAssetFileUrl(
                              workspaceId,
                              item.thumbnail_asset_id,
                            )}
                            alt={item.title}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ) : null}

                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onOpenDrawer(item, "summary")}
                          className="block max-w-[300px] truncate text-left font-semibold text-ink transition-colors hover:text-app-accent cursor-pointer"
                        >
                          {item.title}
                        </button>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                          <span>
                            {CONTENT_FORMAT_LABELS[item.format] ?? item.format}
                          </span>
                          {item.category && item.category !== "umum" ? (
                            <>
                              <span>·</span>
                              <span>
                                {IDEA_CATEGORY_LABELS[item.category] ??
                                  item.category}
                              </span>
                            </>
                          ) : null}
                          {assetsCount > 0 ? (
                            <span className="inline-flex items-center gap-0.5 tabular-nums">
                              <span>·</span>
                              <PaperclipIcon className="h-3 w-3" />
                              <span>{assetsCount}</span>
                            </span>
                          ) : null}
                          {isArchived ? (
                            <span className="font-medium text-warning">
                              · Arsip
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Platform */}
                  <td className="px-3 py-3 align-middle">
                    {(item.platforms ?? []).length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {item.platforms.map((platform) => (
                          <span
                            key={platform}
                            className="rounded-[5px] border border-border bg-canvas px-1.5 py-0.5 text-[11px] font-medium text-ink/85"
                          >
                            {PLATFORM_SHORT_MAP[platform] ?? platform}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-muted">—</span>
                    )}
                  </td>

                  {/* Production Stage */}
                  <td className="px-3 py-3 align-middle whitespace-nowrap">
                    <StatusBadge
                      tone={CONTENT_STAGE_TONES[item.stage]}
                      label={CONTENT_STAGE_LABELS[item.stage]}
                    />
                  </td>

                  {/* Priority */}
                  <td className="px-3 py-3 align-middle whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${priority.textClass}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${priority.dotClass}`}
                      />
                      <span>{priority.label}</span>
                    </span>
                  </td>

                  {/* Checklist Progress */}
                  <td className="px-3 py-3 align-middle whitespace-nowrap">
                    {hasChecklist ? (
                      <div className="flex items-center gap-2 text-xs tabular-nums">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            item.checklist_done === item.checklist_total
                              ? "font-medium text-success"
                              : "text-muted"
                          }`}
                        >
                          <ListChecksIcon className="h-3.5 w-3.5" />
                          <span>
                            {item.checklist_done}/{item.checklist_total}
                          </span>
                        </span>
                        <div className="h-1.5 w-12 overflow-hidden rounded-full bg-canvas">
                          {checklistPct > 0 ? (
                            <div
                              className={`h-full rounded-full ${
                                checklistPct === 100
                                  ? "bg-success"
                                  : "bg-app-accent"
                              }`}
                              style={{ width: `${checklistPct}%` }}
                            />
                          ) : null}
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs text-muted">—</span>
                    )}
                  </td>

                  {/* Deadline */}
                  <td className="px-3 py-3 align-middle whitespace-nowrap text-xs tabular-nums">
                    {item.due_at ? (
                      <span
                        className={`inline-flex items-center gap-1 ${
                          overdue ? "font-medium text-warning" : "text-muted"
                        }`}
                      >
                        <CalendarIcon className="h-3.5 w-3.5" />
                        <span>
                          {formatIdeaDateInTimezone(item.due_at, timezone)}
                        </span>
                      </span>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>

                  {/* Updated At */}
                  <td className="px-3 py-3 align-middle whitespace-nowrap text-xs text-muted tabular-nums">
                    {formatDateTimeInTimezone(item.updated_at, timezone)}
                  </td>

                  {/* Context Actions */}
                  <td className="px-4 py-3 align-middle text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {canEdit && !isArchived && allowedTargets.length > 0 ? (
                        <select
                          aria-label={`Pindahkan tahap ${item.title}`}
                          value=""
                          disabled={isBusy}
                          onChange={(e) => {
                            const val = e.target.value as ContentStage | "";
                            if (val) {
                              onTransition(item, val);
                            }
                          }}
                          className="h-8 rounded-[7px] border border-border bg-surface px-2 text-xs font-medium text-ink cursor-pointer"
                        >
                          <option value="">Pindah...</option>
                          {allowedTargets.map((target) => (
                            <option key={target} value={target}>
                              Ke {CONTENT_STAGE_LABELS[target]}
                            </option>
                          ))}
                        </select>
                      ) : canEdit && !isArchived && item.stage === "completed" ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onReopen(item)}
                          className="h-8 rounded-[7px] border border-border bg-surface px-2.5 text-xs font-medium text-ink hover:bg-canvas cursor-pointer disabled:opacity-50"
                        >
                          Buka kembali
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => onOpenDrawer(item, "script")}
                        title="Buka editor naskah"
                        className="inline-flex h-8 items-center gap-1 rounded-[7px] border border-border bg-surface px-2.5 text-xs font-medium text-ink hover:bg-canvas cursor-pointer"
                      >
                        <FileTextIcon className="h-3.5 w-3.5 text-muted" />
                        <span>Naskah</span>
                      </button>

                      {canEdit ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onArchiveToggle(item)}
                          aria-label={
                            isArchived
                              ? `Pulihkan ${item.title}`
                              : `Arsipkan ${item.title}`
                          }
                          title={isArchived ? "Pulihkan" : "Arsipkan"}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] border border-border bg-surface text-muted hover:bg-canvas hover:text-ink cursor-pointer disabled:opacity-50"
                        >
                          {isArchived ? (
                            <RotateCcwIcon className="h-3.5 w-3.5" />
                          ) : (
                            <ArchiveIcon className="h-3.5 w-3.5" />
                          )}
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
