"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  KanbanIcon,
  ListIcon,
  PlusIcon,
  SearchIcon,
  XIcon,
} from "@/components/ui/icons";
import { ErrorState } from "@/components/ui/state-panel";
import {
  archiveContent,
  listContents,
  reorderContent,
  reopenContent,
  restoreContent,
  transitionContentStage,
} from "@/lib/api/client";
import {
  ApiClientError,
  type ApiMeta,
  type ContentArchivedFilter,
  type ContentDeadlineFilter,
  type ContentFormat,
  type ContentItem,
  type ContentSortOption,
  type ContentStage,
  type IdeaPriority,
  type Platform,
  type WorkspaceSummary,
} from "@/lib/api/types";
import {
  CONTENT_DEADLINE_FILTER_OPTIONS,
  CONTENT_FORMAT_OPTIONS,
  CONTENT_SORT_OPTIONS,
  CONTENT_STAGE_LABELS,
  CONTENT_STAGE_ORDER,
  IDEA_PRIORITY_OPTIONS,
  PLATFORM_OPTIONS,
} from "@/lib/production-meta";
import { ContentCreateModal } from "./content-create-modal";
import {
  ContentDetailDrawer,
  type DrawerTab,
} from "./content-detail-drawer";
import { ProductionKanbanBoard } from "./production-kanban-board";
import { ProductionListView } from "./production-list-view";
import {
  contentViewStorageKey,
  getServerContentView,
  readContentView,
  subscribeContentView,
  writeContentView,
  type ProductionViewMode,
} from "./production-preferences";

interface ProductionBoardProps {
  userId: string;
  workspace: WorkspaceSummary;
  initialItems: ContentItem[];
  initialMeta: ApiMeta;
  initialStageFilter?: ContentStage | "";
  initialViewOverride?: ProductionViewMode | null;
  serverNowIso: string;
}

interface FilterState {
  q: string;
  stage: ContentStage | "";
  format: ContentFormat | "";
  platform: Platform | "";
  priority: IdeaPriority | "";
  deadline: ContentDeadlineFilter;
  sort: ContentSortOption;
  archived: ContentArchivedFilter;
}

const ARCHIVED_OPTIONS: ReadonlyArray<{
  value: ContentArchivedFilter;
  label: string;
}> = [
  { value: "false", label: "Aktif" },
  { value: "true", label: "Arsip" },
  { value: "all", label: "Semua status" },
];

export function ProductionBoard({
  userId,
  workspace,
  initialItems,
  initialMeta,
  initialStageFilter = "",
  initialViewOverride = null,
  serverNowIso,
}: ProductionBoardProps) {
  const router = useRouter();
  const canEdit = workspace.role === "owner" || workspace.role === "editor";
  const nowMs = useMemo(() => new Date(serverNowIso).getTime(), [serverNowIso]);

  // Persisted view preference per user (board | list)
  const viewKey = contentViewStorageKey(userId);
  const subscribeView = useCallback(
    (cb: () => void) => subscribeContentView(viewKey, cb),
    [viewKey],
  );
  const getViewSnapshot = useCallback(() => readContentView(viewKey), [viewKey]);
  const storedViewMode = useSyncExternalStore(
    subscribeView,
    getViewSnapshot,
    getServerContentView,
  );
  const [viewOverride, setViewOverride] = useState<ProductionViewMode | null>(
    initialViewOverride,
  );
  const viewMode: ProductionViewMode = viewOverride ?? storedViewMode;

  const handleSelectView = (next: ProductionViewMode) => {
    setViewOverride(null);
    writeContentView(viewKey, next);
  };

  const [items, setItems] = useState<ContentItem[]>(initialItems);
  const [meta, setMeta] = useState<ApiMeta>(initialMeta);
  const [filters, setFilters] = useState<FilterState>({
    q: "",
    stage: initialStageFilter,
    format: "",
    platform: "",
    priority: "",
    deadline: "",
    sort: "board",
    archived: "false",
  });
  const [searchInput, setSearchInput] = useState("");

  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "danger" | "warning" | "info";
    message: string;
    canReload?: boolean;
  } | null>(null);
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});

  // Create modal & Right-side detail drawer
  const [createOpen, setCreateOpen] = useState(false);
  const [drawerState, setDrawerState] = useState<{
    contentId: string;
    initialContent: ContentItem;
    initialTab: DrawerTab;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const filtersRef = useRef(filters);
  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  const fetchContents = useCallback(
    async (next: FilterState) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setListError(null);
      setFilters(next);

      try {
        const response = await listContents(
          workspace.id,
          {
            q: next.q || undefined,
            stage: next.stage || undefined,
            format: next.format || undefined,
            platform: next.platform || undefined,
            priority: next.priority || undefined,
            deadline: next.deadline || undefined,
            sort: next.sort,
            archived: next.archived,
            page: 1,
            per_page: 100,
          },
          controller.signal,
        );
        if (controller.signal.aborted) {
          return;
        }
        setItems(response.data);
        setMeta(response.meta);
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        setListError(
          err instanceof ApiClientError
            ? err.message
            : "Gagal memuat daftar produksi konten.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [workspace.id],
  );

  // Live debounced search without Apply/Search button
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === filtersRef.current.q) {
      return;
    }

    const timer = window.setTimeout(() => {
      void fetchContents({
        ...filtersRef.current,
        q: trimmed,
      });
    }, 260);

    return () => window.clearTimeout(timer);
  }, [searchInput, fetchContents]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const updateFilter = (patch: Partial<FilterState>) => {
    setFeedback(null);
    void fetchContents({
      ...filters,
      ...patch,
    });
  };

  const handleResetFilters = () => {
    setSearchInput("");
    setFeedback(null);
    if (initialStageFilter) {
      router.push(`/app/${workspace.id}/content`);
      return;
    }
    void fetchContents({
      q: "",
      stage: "",
      format: "",
      platform: "",
      priority: "",
      deadline: "",
      sort: "board",
      archived: "false",
    });
  };

  const setItemBusy = (id: string, busy: boolean) => {
    setBusyIds((prev) => {
      if (busy) {
        return { ...prev, [id]: true };
      }
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleTransition = async (
    item: ContentItem,
    targetStage: ContentStage,
    targetPosition?: number,
  ) => {
    if (
      !canEdit ||
      item.archived_at !== null ||
      item.stage === targetStage ||
      busyIds[item.id]
    ) {
      return;
    }

    setFeedback(null);
    setItemBusy(item.id, true);

    const previousItems = items;
    // Optimistic stage + column order update with full rollback on failure
    setItems((prev) => {
      const without = prev.filter((row) => row.id !== item.id);
      const destSiblings = without
        .filter((row) => row.stage === targetStage)
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
      const insertAt =
        targetPosition !== undefined
          ? Math.max(0, Math.min(targetPosition, destSiblings.length))
          : destSiblings.length;

      const moved: ContentItem = {
        ...item,
        stage: targetStage,
        position: insertAt,
      };
      const updatedDest = [
        ...destSiblings.slice(0, insertAt),
        moved,
        ...destSiblings.slice(insertAt),
      ].map((row, idx) => ({ ...row, position: idx }));

      const others = without.filter((row) => row.stage !== targetStage);
      return [...others, ...updatedDest];
    });

    try {
      const updated = await transitionContentStage(workspace.id, item.id, {
        stage: targetStage,
        position: targetPosition,
        version: item.version,
      });
      setItems((prev) =>
        prev.map((row) => (row.id === updated.id ? updated : row)),
      );
      setFeedback({
        tone: "success",
        message: `"${updated.title}" dipindahkan ke ${CONTENT_STAGE_LABELS[updated.stage]}.`,
      });
      router.refresh();
    } catch (err) {
      setItems(previousItems);
      if (err instanceof ApiClientError) {
        setFeedback({
          tone: err.code === "VERSION_CONFLICT" ? "warning" : "danger",
          message: err.message,
          canReload: err.code === "VERSION_CONFLICT",
        });
      } else {
        setFeedback({
          tone: "danger",
          message: "Gagal memindahkan tahap konten. Perubahan dikembalikan.",
        });
      }
    } finally {
      setItemBusy(item.id, false);
    }
  };

  const handleReorder = async (item: ContentItem, targetPosition: number) => {
    if (!canEdit || item.archived_at !== null || busyIds[item.id]) {
      return;
    }

    setFeedback(null);
    setItemBusy(item.id, true);

    const previousItems = items;
    setItems((prev) => {
      const stageItems = prev
        .filter((row) => row.stage === item.stage)
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
      const fromIdx = stageItems.findIndex((row) => row.id === item.id);
      if (fromIdx < 0) {
        return prev;
      }
      const clamped = Math.max(
        0,
        Math.min(targetPosition, stageItems.length - 1),
      );
      if (clamped === fromIdx) {
        return prev;
      }
      const reordered = [...stageItems];
      const [moved] = reordered.splice(fromIdx, 1);
      reordered.splice(clamped, 0, moved);
      const indexed = reordered.map((row, idx) => ({ ...row, position: idx }));
      const others = prev.filter((row) => row.stage !== item.stage);
      return [...others, ...indexed];
    });

    try {
      const updated = await reorderContent(workspace.id, item.id, {
        position: targetPosition,
        version: item.version,
      });
      setItems((prev) =>
        prev.map((row) => (row.id === updated.id ? updated : row)),
      );
    } catch (err) {
      setItems(previousItems);
      if (err instanceof ApiClientError && err.status === 404) {
        setFeedback({
          tone: "warning",
          message:
            "Endpoint urutan kartu belum aktif di backend. Jalankan migrasi dan mulai ulang server Laravel Go.",
        });
      } else if (err instanceof ApiClientError) {
        setFeedback({
          tone: err.code === "VERSION_CONFLICT" ? "warning" : "danger",
          message: err.message,
          canReload: err.code === "VERSION_CONFLICT",
        });
      } else {
        setFeedback({
          tone: "danger",
          message: "Gagal menyimpan urutan kartu. Perubahan dikembalikan.",
        });
      }
    } finally {
      setItemBusy(item.id, false);
    }
  };

  const handleReopen = async (item: ContentItem) => {
    if (!canEdit || item.stage !== "completed" || busyIds[item.id]) {
      return;
    }
    setFeedback(null);
    setItemBusy(item.id, true);

    try {
      const updated = await reopenContent(workspace.id, item.id, {
        version: item.version,
      });
      setItems((prev) =>
        prev.map((row) => (row.id === updated.id ? updated : row)),
      );
      setFeedback({
        tone: "success",
        message: `"${updated.title}" dibuka kembali ke tahap Siap.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal membuka kembali konten.",
        canReload:
          err instanceof ApiClientError && err.code === "VERSION_CONFLICT",
      });
    } finally {
      setItemBusy(item.id, false);
    }
  };

  const handleArchiveToggle = async (item: ContentItem) => {
    if (!canEdit || busyIds[item.id]) {
      return;
    }
    setFeedback(null);
    setItemBusy(item.id, true);

    try {
      if (item.archived_at) {
        await restoreContent(workspace.id, item.id);
        setFeedback({
          tone: "success",
          message: `"${item.title}" dipulihkan kembali ke tahap ${CONTENT_STAGE_LABELS[item.stage]}.`,
        });
      } else {
        await archiveContent(workspace.id, item.id);
        setFeedback({
          tone: "info",
          message: `"${item.title}" diarsipkan dengan tahap terakhir tetap tersimpan.`,
        });
      }
      await fetchContents(filters);
      router.refresh();
    } catch (err) {
      setFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal memperbarui status arsip konten.",
      });
    } finally {
      setItemBusy(item.id, false);
    }
  };

  const handleContentCreated = (
    created: ContentItem,
    source: "scratch" | "idea",
  ) => {
    setFeedback({
      tone: "success",
      message:
        source === "idea"
          ? `Ide "${created.title}" berhasil masuk ke tahap Draft.`
          : `Konten "${created.title}" dibuat di tahap Draft.`,
    });
    void fetchContents(filters);
    router.refresh();
  };

  const handleDrawerContentMutated = useCallback(
    (updated: ContentItem) => {
      setItems((prev) => {
        const exists = prev.some((row) => row.id === updated.id);
        if (!exists) {
          return prev;
        }
        return prev.map((row) => (row.id === updated.id ? updated : row));
      });
      router.refresh();
    },
    [router],
  );

  const itemsByStage = useMemo(() => {
    const grouped: Record<ContentStage, ContentItem[]> = {
      draft: [],
      scripting: [],
      production: [],
      review: [],
      ready: [],
      completed: [],
    };
    for (const item of items) {
      grouped[item.stage]?.push(item);
    }
    if (filters.sort === "board") {
      for (const stage of CONTENT_STAGE_ORDER) {
        grouped[stage].sort((a, b) => {
          const posDiff = (a.position ?? 0) - (b.position ?? 0);
          if (posDiff !== 0) {
            return posDiff;
          }
          return (
            new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
          );
        });
      }
    }
    return grouped;
  }, [items, filters.sort]);

  const hasActiveFilter =
    filters.q !== "" ||
    filters.stage !== "" ||
    filters.format !== "" ||
    filters.platform !== "" ||
    filters.priority !== "" ||
    filters.deadline !== "" ||
    filters.archived !== "false";

  const isScriptStudioFocus = filters.stage === "scripting";

  return (
    <div className="min-w-0 space-y-5">
      {/* Compact Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[28px]">
            {isScriptStudioFocus ? "Studio Naskah" : "Produksi Konten"}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {isScriptStudioFocus
              ? "Fokus menulis hook, narasi, dan adegan untuk konten yang sedang masuk tahap Naskah."
              : "Kelola alur kerja konten dari Draft hingga Siap terbit, lengkap dengan checklist, naskah, dan media."}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {/* Board / Daftar switcher persisted per user */}
          <div
            role="group"
            aria-label="Mode tampilan produksi"
            className="inline-flex h-9 items-center rounded-[8px] border border-border bg-surface p-0.5"
          >
            <button
              type="button"
              aria-pressed={viewMode === "board"}
              onClick={() => handleSelectView("board")}
              className={`inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2.5 text-[13px] font-medium transition-colors cursor-pointer ${
                viewMode === "board"
                  ? "bg-app-accent/12 text-app-accent"
                  : "text-muted hover:text-ink"
              }`}
            >
              <KanbanIcon className="h-4 w-4" />
              <span>Board</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "list"}
              onClick={() => handleSelectView("list")}
              className={`inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2.5 text-[13px] font-medium transition-colors cursor-pointer ${
                viewMode === "list"
                  ? "bg-app-accent/12 text-app-accent"
                  : "text-muted hover:text-ink"
              }`}
            >
              <ListIcon className="h-4 w-4" />
              <span>Daftar</span>
            </button>
          </div>

          {canEdit ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setCreateOpen(true)}
            >
              <PlusIcon className="h-[18px] w-[18px]" />
              <span>Konten baru</span>
            </Button>
          ) : null}
        </div>
      </div>

      {!canEdit ? (
        <AlertBanner
          tone="info"
          message="Anda masuk sebagai Viewer di workspace ini. Anda dapat membuka detail konten, naskah, dan checklist tanpa hak ubah."
        />
      ) : null}

      {feedback ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <AlertBanner tone={feedback.tone} message={feedback.message} />
          </div>
          {feedback.canReload ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setFeedback(null);
                void fetchContents(filters);
              }}
            >
              Muat ulang data
            </Button>
          ) : null}
        </div>
      ) : null}

      {/* Borderless Live Search + Filter Toolbar */}
      <div className="space-y-2.5 border-b border-border pb-4">
        <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
          {/* Debounced Live Search (no Apply/Search button) */}
          <div className="relative min-w-0 flex-1 xl:max-w-xs">
            <label htmlFor="content-live-search" className="sr-only">
              Cari konten produksi
            </label>
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="content-live-search"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari judul atau catatan..."
              className="h-9 w-full rounded-[8px] border border-border bg-surface pr-8 pl-9 text-sm text-ink placeholder:text-muted/75 focus:border-app-accent"
            />
            {searchInput ? (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => {
                  setSearchInput("");
                  if (filters.q !== "") {
                    updateFilter({ q: "" });
                  }
                }}
                className="absolute top-1/2 right-2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-muted hover:bg-canvas hover:text-ink cursor-pointer"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          {/* Inline Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="prod-filter-platform" className="sr-only">
              Filter platform
            </label>
            <select
              id="prod-filter-platform"
              value={filters.platform}
              onChange={(e) =>
                updateFilter({ platform: e.target.value as Platform | "" })
              }
              className="h-9 rounded-[8px] border border-border bg-surface px-2.5 text-[13px] text-ink cursor-pointer"
            >
              <option value="">Semua platform</option>
              {PLATFORM_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <label htmlFor="prod-filter-format" className="sr-only">
              Filter format
            </label>
            <select
              id="prod-filter-format"
              value={filters.format}
              onChange={(e) =>
                updateFilter({ format: e.target.value as ContentFormat | "" })
              }
              className="h-9 rounded-[8px] border border-border bg-surface px-2.5 text-[13px] text-ink cursor-pointer"
            >
              <option value="">Semua format</option>
              {CONTENT_FORMAT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <label htmlFor="prod-filter-stage" className="sr-only">
              Filter tahap produksi
            </label>
            <select
              id="prod-filter-stage"
              value={filters.stage}
              onChange={(e) =>
                updateFilter({ stage: e.target.value as ContentStage | "" })
              }
              className="h-9 rounded-[8px] border border-border bg-surface px-2.5 text-[13px] text-ink cursor-pointer"
            >
              <option value="">Semua tahap</option>
              {CONTENT_STAGE_ORDER.map((stage) => (
                <option key={stage} value={stage}>
                  {CONTENT_STAGE_LABELS[stage]}
                </option>
              ))}
            </select>

            <label htmlFor="prod-filter-priority" className="sr-only">
              Filter prioritas
            </label>
            <select
              id="prod-filter-priority"
              value={filters.priority}
              onChange={(e) =>
                updateFilter({
                  priority: e.target.value as IdeaPriority | "",
                })
              }
              className="h-9 rounded-[8px] border border-border bg-surface px-2.5 text-[13px] text-ink cursor-pointer"
            >
              <option value="">Semua prioritas</option>
              {IDEA_PRIORITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Prioritas: {opt.label}
                </option>
              ))}
            </select>

            <label htmlFor="prod-filter-deadline" className="sr-only">
              Filter tenggat
            </label>
            <select
              id="prod-filter-deadline"
              value={filters.deadline}
              onChange={(e) =>
                updateFilter({
                  deadline: e.target.value as ContentDeadlineFilter,
                })
              }
              className="h-9 rounded-[8px] border border-border bg-surface px-2.5 text-[13px] text-ink cursor-pointer"
            >
              {CONTENT_DEADLINE_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <label htmlFor="prod-filter-archived" className="sr-only">
              Filter arsip
            </label>
            <select
              id="prod-filter-archived"
              value={filters.archived}
              onChange={(e) =>
                updateFilter({
                  archived: e.target.value as ContentArchivedFilter,
                })
              }
              className="h-9 rounded-[8px] border border-border bg-surface px-2.5 text-[13px] text-ink cursor-pointer"
            >
              {ARCHIVED_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {viewMode === "list" ? (
              <>
                <label htmlFor="prod-sort" className="sr-only">
                  Urutkan daftar konten
                </label>
                <select
                  id="prod-sort"
                  value={filters.sort}
                  onChange={(e) =>
                    updateFilter({
                      sort: e.target.value as ContentSortOption,
                    })
                  }
                  className="h-9 rounded-[8px] border border-border bg-surface px-2.5 text-[13px] text-ink cursor-pointer"
                >
                  {CONTENT_SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </>
            ) : null}
          </div>
        </div>

        {/* Summary & Reset strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <p className="tabular-nums">
            {meta.total} konten
            {viewMode === "board"
              ? " · Seret kartu antar tahap atau buka menu kartu untuk pindah cepat"
              : ""}
          </p>
          {hasActiveFilter ? (
            <button
              type="button"
              onClick={handleResetFilters}
              className="font-medium text-app-accent hover:underline cursor-pointer"
            >
              Reset filter
            </button>
          ) : null}
        </div>
      </div>

      {/* Main Content Area: Error / Loading / Board (Always 6 columns) or List */}
      {listError ? (
        <ErrorState
          title="Gagal memuat produksi konten"
          message={listError}
          onRetry={() => void fetchContents(filters)}
        />
      ) : loading ? (
        viewMode === "board" ? (
          <div className="w-full overflow-x-auto pb-3" aria-busy="true">
            <div className="flex min-w-max gap-3.5">
              {CONTENT_STAGE_ORDER.map((stage) => (
                <div
                  key={stage}
                  className="w-[276px] sm:w-[288px] shrink-0 space-y-2.5 rounded-[12px] border border-border bg-canvas/80 p-2.5"
                >
                  <div className="h-6 w-28 animate-pulse rounded bg-border/70" />
                  <div className="h-24 animate-pulse rounded-[10px] bg-surface border border-border" />
                  <div className="h-20 animate-pulse rounded-[10px] bg-surface border border-border" />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div
            aria-busy="true"
            className="divide-y divide-border overflow-hidden rounded-[10px] border border-border bg-surface"
          >
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="h-14 animate-pulse bg-surface px-4 py-3" />
            ))}
          </div>
        )
      ) : viewMode === "board" ? (
        <ProductionKanbanBoard
          itemsByStage={itemsByStage}
          workspaceId={workspace.id}
          timezone={workspace.timezone}
          canEdit={canEdit}
          busyIds={busyIds}
          nowMs={nowMs}
          activeStageFilter={filters.stage}
          onOpenCreate={() => setCreateOpen(true)}
          onOpenDrawer={(item, tab = "summary") =>
            setDrawerState({
              contentId: item.id,
              initialContent: item,
              initialTab: tab,
            })
          }
          onTransition={(item, targetStage, targetPos) =>
            void handleTransition(item, targetStage, targetPos)
          }
          onReorder={(item, targetPos) => void handleReorder(item, targetPos)}
          onInvalidDrop={(message) =>
            setFeedback({ tone: "warning", message })
          }
          onReopen={(item) => void handleReopen(item)}
          onArchiveToggle={(item) => void handleArchiveToggle(item)}
        />
      ) : (
        <ProductionListView
          items={items}
          workspaceId={workspace.id}
          timezone={workspace.timezone}
          canEdit={canEdit}
          busyIds={busyIds}
          nowMs={nowMs}
          hasActiveFilter={hasActiveFilter}
          onResetFilters={handleResetFilters}
          onOpenCreate={() => setCreateOpen(true)}
          onOpenDrawer={(item, tab = "summary") =>
            setDrawerState({
              contentId: item.id,
              initialContent: item,
              initialTab: tab,
            })
          }
          onTransition={(item, targetStage) =>
            void handleTransition(item, targetStage)
          }
          onReopen={(item) => void handleReopen(item)}
          onArchiveToggle={(item) => void handleArchiveToggle(item)}
        />
      )}

      {/* Centered Content Creation Modal (Scratch or Pick from Kotak Ide) */}
      <ContentCreateModal
        open={createOpen}
        workspaceId={workspace.id}
        onClose={() => setCreateOpen(false)}
        onCreated={handleContentCreated}
      />

      {/* Wide Right-Side Content Detail Workspace Drawer */}
      <ContentDetailDrawer
        contentId={drawerState?.contentId ?? null}
        initialContent={drawerState?.initialContent ?? null}
        initialTab={drawerState?.initialTab ?? "summary"}
        workspace={workspace}
        canEdit={canEdit}
        onClose={() => setDrawerState(null)}
        onContentMutated={handleDrawerContentMutated}
      />
    </div>
  );
}
