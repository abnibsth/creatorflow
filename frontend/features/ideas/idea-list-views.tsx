"use client";

import Link from "next/link";

import {
  ArchiveIcon,
  ArrowRightIcon,
  ClockIcon,
  ExternalLinkIcon,
  PenLineIcon,
  RotateCcwIcon,
  Trash2Icon,
} from "@/components/ui/icons";
import type { IdeaItem, IdeaPriority } from "@/lib/api/types";
import {
  IDEA_CATEGORY_LABELS,
  IDEA_PLATFORM_LABELS,
  IDEA_PRIORITY_LABELS,
  formatIdeaDateInTimezone,
} from "@/lib/production-meta";
import { isSafeHttpUrl, type IdeaViewMode } from "./idea-preferences";

interface IdeaListViewsProps {
  items: IdeaItem[];
  viewMode: IdeaViewMode;
  workspaceId: string;
  timezone: string;
  canEdit: boolean;
  busyId: string | null;
  onSelectIdea: (idea: IdeaItem) => void;
  onTagClick: (tag: string) => void;
  onConvert: (idea: IdeaItem) => void;
  onArchiveToggle: (idea: IdeaItem) => void;
  onRequestDelete: (idea: IdeaItem) => void;
}

function priorityStyle(priority: IdeaPriority): {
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

function ideaStatusChip(idea: IdeaItem): {
  label: string;
  className: string;
} {
  if (idea.archived_at !== null) {
    return {
      label: "Arsip",
      className: "border-border bg-canvas text-muted",
    };
  }
  if (idea.converted_content_id !== null) {
    return {
      label: "Masuk produksi",
      className: "border-success/25 bg-success/10 text-success",
    };
  }
  return {
    label: "Belum digarap",
    className: "border-app-accent/25 bg-app-accent/10 text-app-accent",
  };
}

export function IdeaListSkeleton({ viewMode }: { viewMode: IdeaViewMode }) {
  if (viewMode === "list") {
    return (
      <div
        aria-busy="true"
        aria-label="Memuat daftar ide"
        className="divide-y divide-border overflow-hidden rounded-[10px] border border-border bg-surface"
      >
        {[0, 1, 2, 3, 4].map((idx) => (
          <div key={idx} className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-4 w-2/5 animate-pulse rounded bg-border/70" />
              <div className="h-3.5 w-3/5 animate-pulse rounded bg-border/50" />
            </div>
            <div className="h-8 w-28 shrink-0 animate-pulse rounded-[8px] bg-border/60" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      aria-busy="true"
      aria-label="Memuat daftar ide"
      className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3"
    >
      {[0, 1, 2, 3, 4, 5].map((idx) => (
        <div
          key={idx}
          className="space-y-3 rounded-[10px] border border-border bg-surface p-4"
        >
          <div className="flex items-center justify-between">
            <div className="h-5 w-24 animate-pulse rounded-full bg-border/60" />
            <div className="h-4 w-16 animate-pulse rounded bg-border/50" />
          </div>
          <div className="h-5 w-4/5 animate-pulse rounded bg-border/70" />
          <div className="h-10 w-full animate-pulse rounded bg-border/45" />
          <div className="h-8 w-full animate-pulse rounded bg-border/50" />
        </div>
      ))}
    </div>
  );
}

export function IdeaListViews({
  items,
  viewMode,
  workspaceId,
  timezone,
  canEdit,
  busyId,
  onSelectIdea,
  onTagClick,
  onConvert,
  onArchiveToggle,
  onRequestDelete,
}: IdeaListViewsProps) {
  if (viewMode === "list") {
    return (
      <div className="overflow-hidden rounded-[10px] border border-border bg-surface">
        <ul className="divide-y divide-border">
          {items.map((idea) => {
            const isBusy = busyId === idea.id;
            const isArchived = idea.archived_at !== null;
            const isConverted = idea.converted_content_id !== null;
            const status = ideaStatusChip(idea);
            const priority = priorityStyle(idea.priority ?? "medium");
            const categoryLabel =
              IDEA_CATEGORY_LABELS[idea.category ?? "umum"] ?? "Umum";
            const platformLabel =
              IDEA_PLATFORM_LABELS[idea.platform ?? "tiktok"] ?? "TikTok";
            const previewText = idea.hook?.trim() || idea.description?.trim() || "";
            const isHookPreview = Boolean(idea.hook?.trim());

            return (
              <li
                key={idea.id}
                className="group flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-canvas/70 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectIdea(idea)}
                      className="max-w-full truncate text-left text-[15px] font-semibold text-ink transition-colors hover:text-app-accent cursor-pointer"
                    >
                      {idea.title}
                    </button>

                    <span
                      className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${status.className}`}
                    >
                      {status.label}
                    </span>
                  </div>

                  {previewText ? (
                    <p
                      className={`line-clamp-1 text-[13px] ${
                        isHookPreview
                          ? "border-l-2 border-app-accent/40 pl-2 text-ink/80"
                          : "text-muted"
                      }`}
                    >
                      {isHookPreview ? `"${previewText}"` : previewText}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    <span className="font-medium text-ink/80">{platformLabel}</span>
                    <span>{categoryLabel}</span>
                    <span className={`inline-flex items-center gap-1 ${priority.textClass}`}>
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${priority.dotClass}`}
                      />
                      <span>Prioritas {priority.label}</span>
                    </span>
                    {idea.estimated_duration ? (
                      <span className="inline-flex items-center gap-1">
                        <ClockIcon className="h-3.5 w-3.5" />
                        <span>{idea.estimated_duration}</span>
                      </span>
                    ) : null}
                    <span className="tabular-nums">
                      {formatIdeaDateInTimezone(idea.updated_at, timezone)}
                    </span>

                    {(idea.tags ?? []).slice(0, 3).map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => onTagClick(tag)}
                        className="rounded-full border border-border bg-canvas px-2 py-0.5 text-[11px] text-muted transition-colors hover:border-app-accent hover:text-app-accent cursor-pointer"
                      >
                        #{tag}
                      </button>
                    ))}
                    {(idea.tags ?? []).length > 3 ? (
                      <span className="text-[11px] text-muted">
                        +{(idea.tags ?? []).length - 3}
                      </span>
                    ) : null}

                    {isSafeHttpUrl(idea.reference_url) ? (
                      <a
                        href={idea.reference_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-app-accent hover:underline"
                      >
                        <span>Referensi</span>
                        <ExternalLinkIcon className="h-3 w-3" />
                      </a>
                    ) : null}
                  </div>
                </div>

                {/* Row Actions */}
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {isConverted && idea.converted_content_id ? (
                    <Link
                      href={`/app/${workspaceId}/content/${idea.converted_content_id}`}
                      className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-border bg-surface px-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-canvas"
                    >
                      <span>Buka produksi</span>
                      <ArrowRightIcon className="h-3.5 w-3.5 text-muted" />
                    </Link>
                  ) : canEdit && !isArchived ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onConvert(idea)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-app-accent px-2.5 text-[13px] font-medium text-white transition-colors hover:bg-sky-deep disabled:opacity-50 cursor-pointer"
                    >
                      <span>{isBusy ? "Memproses..." : "Mulai produksi"}</span>
                      <ArrowRightIcon className="h-3.5 w-3.5" />
                    </button>
                  ) : null}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onSelectIdea(idea)}
                    aria-label={`Edit ide ${idea.title}`}
                    title={canEdit ? "Detail & edit" : "Lihat detail"}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-border bg-surface text-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-50 cursor-pointer"
                  >
                    <PenLineIcon className="h-4 w-4" />
                  </button>

                  {canEdit ? (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onArchiveToggle(idea)}
                        aria-label={
                          isArchived
                            ? `Pulihkan ide ${idea.title}`
                            : `Arsipkan ide ${idea.title}`
                        }
                        title={isArchived ? "Pulihkan" : "Arsipkan"}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-border bg-surface text-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-50 cursor-pointer"
                      >
                        {isArchived ? (
                          <RotateCcwIcon className="h-4 w-4" />
                        ) : (
                          <ArchiveIcon className="h-4 w-4" />
                        )}
                      </button>

                      {!isConverted ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onRequestDelete(idea)}
                          aria-label={`Hapus ide ${idea.title}`}
                          title="Hapus permanen"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-border bg-surface text-muted transition-colors hover:border-danger/35 hover:bg-danger/5 hover:text-danger disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2Icon className="h-4 w-4" />
                        </button>
                      ) : null}
                    </>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  // Grid View
  return (
    <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((idea) => {
        const isBusy = busyId === idea.id;
        const isArchived = idea.archived_at !== null;
        const isConverted = idea.converted_content_id !== null;
        const status = ideaStatusChip(idea);
        const priority = priorityStyle(idea.priority ?? "medium");
        const categoryLabel =
          IDEA_CATEGORY_LABELS[idea.category ?? "umum"] ?? "Umum";
        const platformLabel =
          IDEA_PLATFORM_LABELS[idea.platform ?? "tiktok"] ?? "TikTok";
        const previewText = idea.hook?.trim() || idea.description?.trim() || "";
        const isHookPreview = Boolean(idea.hook?.trim());

        return (
          <article
            key={idea.id}
            className="flex flex-col justify-between gap-3.5 rounded-[10px] border border-border bg-surface p-4 transition-colors hover:border-ink/20"
          >
            <div className="space-y-2.5">
              {/* Top meta row: status + priority */}
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${status.className}`}
                >
                  {status.label}
                </span>

                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-medium ${priority.textClass}`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${priority.dotClass}`}
                  />
                  <span>{priority.label}</span>
                </span>
              </div>

              {/* Title (opens right-side detail drawer) */}
              <h3 className="text-[15px] font-semibold leading-snug text-ink">
                <button
                  type="button"
                  onClick={() => onSelectIdea(idea)}
                  className="line-clamp-2 text-left transition-colors hover:text-app-accent cursor-pointer"
                >
                  {idea.title}
                </button>
              </h3>

              {/* Hook or short description */}
              {previewText ? (
                <p
                  className={`line-clamp-2 text-[13px] leading-relaxed ${
                    isHookPreview
                      ? "border-l-2 border-app-accent/40 pl-2.5 text-ink/85"
                      : "text-muted"
                  }`}
                >
                  {isHookPreview ? `"${previewText}"` : previewText}
                </p>
              ) : (
                <p className="text-[13px] text-muted/70">
                  Belum ada hook atau ringkasan konsep.
                </p>
              )}

              {/* Platform, category & tags */}
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs">
                <span className="rounded-[6px] border border-border bg-canvas px-2 py-0.5 font-medium text-ink/85">
                  {platformLabel}
                </span>
                <span className="rounded-[6px] bg-canvas px-2 py-0.5 text-muted">
                  {categoryLabel}
                </span>
                {idea.estimated_duration ? (
                  <span className="inline-flex items-center gap-1 px-1 text-muted">
                    <ClockIcon className="h-3.5 w-3.5" />
                    <span>{idea.estimated_duration}</span>
                  </span>
                ) : null}
              </div>

              {(idea.tags ?? []).length > 0 || isSafeHttpUrl(idea.reference_url) ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {(idea.tags ?? []).slice(0, 3).map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => onTagClick(tag)}
                      className="rounded-full border border-border bg-canvas px-2 py-0.5 text-[11px] font-medium text-muted transition-colors hover:border-app-accent hover:text-app-accent cursor-pointer"
                    >
                      #{tag}
                    </button>
                  ))}
                  {(idea.tags ?? []).length > 3 ? (
                    <span className="text-[11px] text-muted">
                      +{(idea.tags ?? []).length - 3}
                    </span>
                  ) : null}
                  {isSafeHttpUrl(idea.reference_url) ? (
                    <a
                      href={idea.reference_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-app-accent hover:underline"
                    >
                      <span>Referensi</span>
                      <ExternalLinkIcon className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* Footer: updated date + actions */}
            <div className="space-y-2.5 border-t border-border/80 pt-3">
              <div className="flex items-center justify-between gap-2 text-xs text-muted tabular-nums">
                <span>
                  Diubah {formatIdeaDateInTimezone(idea.updated_at, timezone)}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectIdea(idea)}
                  className="font-medium text-ink/80 transition-colors hover:text-app-accent cursor-pointer"
                >
                  {canEdit ? "Edit" : "Detail"}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                {isConverted && idea.converted_content_id ? (
                  <Link
                    href={`/app/${workspaceId}/content/${idea.converted_content_id}`}
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[8px] border border-border bg-canvas px-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-border/40"
                  >
                    <span>Buka produksi</span>
                    <ArrowRightIcon className="h-3.5 w-3.5 text-muted" />
                  </Link>
                ) : canEdit && !isArchived ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onConvert(idea)}
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[8px] bg-app-accent px-2.5 text-[13px] font-medium text-white transition-colors hover:bg-sky-deep disabled:opacity-50 cursor-pointer"
                  >
                    <span>{isBusy ? "Memproses..." : "Mulai produksi"}</span>
                    <ArrowRightIcon className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectIdea(idea)}
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[8px] border border-border bg-surface px-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-canvas cursor-pointer"
                  >
                    <span>Lihat detail</span>
                  </button>
                )}

                {canEdit ? (
                  <>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onArchiveToggle(idea)}
                      aria-label={
                        isArchived
                          ? `Pulihkan ide ${idea.title}`
                          : `Arsipkan ide ${idea.title}`
                      }
                      title={isArchived ? "Pulihkan" : "Arsipkan"}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface text-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-50 cursor-pointer"
                    >
                      {isArchived ? (
                        <RotateCcwIcon className="h-4 w-4" />
                      ) : (
                        <ArchiveIcon className="h-4 w-4" />
                      )}
                    </button>

                    {!isConverted ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onRequestDelete(idea)}
                        aria-label={`Hapus ide ${idea.title}`}
                        title="Hapus permanen"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface text-muted transition-colors hover:border-danger/35 hover:bg-danger/5 hover:text-danger disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2Icon className="h-4 w-4" />
                      </button>
                    ) : null}
                  </>
                ) : null}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
