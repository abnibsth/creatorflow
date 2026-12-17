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
import { ModalDialog } from "@/components/ui/dialog";
import {
  CompassIcon,
  LayoutGridIcon,
  LightbulbIcon,
  ListIcon,
  PlusIcon,
  SearchIcon,
  XIcon,
} from "@/components/ui/icons";
import { ErrorState } from "@/components/ui/state-panel";
import {
  archiveIdea,
  convertIdea,
  deleteIdeaPermanently,
  listIdeas,
  restoreIdea,
} from "@/lib/api/client";
import {
  ApiClientError,
  type ApiMeta,
  type IdeaCategory,
  type IdeaItem,
  type IdeaPlatform,
  type IdeaPriority,
  type IdeaRecommendationsData,
  type IdeaSortOption,
  type IdeaStatusFilter,
  type WorkspaceSummary,
} from "@/lib/api/types";
import {
  IDEA_CATEGORY_OPTIONS,
  IDEA_PLATFORM_OPTIONS,
  IDEA_PRIORITY_OPTIONS,
  IDEA_SORT_OPTIONS,
} from "@/lib/production-meta";
import { IdeaCreateModal } from "./idea-create-modal";
import { IdeaDetailDrawer } from "./idea-detail-drawer";
import { IdeaDiscoveryModal } from "./idea-discovery-modal";
import { IdeaDiscoveryPanel } from "./idea-discovery-panel";
import { IdeaListSkeleton, IdeaListViews } from "./idea-list-views";
import {
  discoveryStateStorageKey,
  getServerDiscoveryState,
  getServerIdeaView,
  ideaViewStorageKey,
  readDiscoveryState,
  readIdeaView,
  subscribeDiscoveryState,
  subscribeIdeaView,
  writeDiscoveryState,
  writeIdeaView,
  type DiscoveryPanelState,
  type IdeaViewMode,
} from "./idea-preferences";

const STATUS_TABS: ReadonlyArray<{ value: IdeaStatusFilter; label: string }> = [
  { value: "active", label: "Semua" },
  { value: "unconverted", label: "Belum digarap" },
  { value: "converted", label: "Masuk produksi" },
  { value: "archived", label: "Arsip" },
];

interface IdeasWorkspaceProps {
  userId: string;
  workspace: WorkspaceSummary;
  initialItems: IdeaItem[];
  initialMeta: ApiMeta;
  initialStatusFilter?: IdeaStatusFilter;
  initialRecommendations: IdeaRecommendationsData | null;
  initialRecommendationsError: string | null;
}

interface FilterState {
  status: IdeaStatusFilter;
  q: string;
  tag: string;
  category: IdeaCategory | "";
  platform: IdeaPlatform | "";
  priority: IdeaPriority | "";
  sort: IdeaSortOption;
  page: number;
}

export function IdeasWorkspace({
  userId,
  workspace,
  initialItems,
  initialMeta,
  initialStatusFilter = "active",
  initialRecommendations,
  initialRecommendationsError,
}: IdeasWorkspaceProps) {
  const router = useRouter();
  const canEdit = workspace.role === "owner" || workspace.role === "editor";

  const normalizedInitialStatus: IdeaStatusFilter =
    initialStatusFilter === "all" ? "active" : initialStatusFilter;

  // Per-user view preference (grid / list)
  const viewKey = ideaViewStorageKey(userId);
  const subscribeView = useCallback(
    (cb: () => void) => subscribeIdeaView(viewKey, cb),
    [viewKey],
  );
  const getViewSnapshot = useCallback(() => readIdeaView(viewKey), [viewKey]);
  const viewMode: IdeaViewMode = useSyncExternalStore(
    subscribeView,
    getViewSnapshot,
    getServerIdeaView,
  );

  // Per-user + workspace discovery panel state (open / collapsed / dismissed)
  const discoveryKey = discoveryStateStorageKey(userId, workspace.id);
  const subscribeDiscovery = useCallback(
    (cb: () => void) => subscribeDiscoveryState(discoveryKey, cb),
    [discoveryKey],
  );
  const getDiscoverySnapshot = useCallback(
    () => readDiscoveryState(discoveryKey),
    [discoveryKey],
  );
  const discoveryState: DiscoveryPanelState = useSyncExternalStore(
    subscribeDiscovery,
    getDiscoverySnapshot,
    getServerDiscoveryState,
  );

  const [items, setItems] = useState<IdeaItem[]>(initialItems);
  const [meta, setMeta] = useState<ApiMeta>(initialMeta);

  const [filters, setFilters] = useState<FilterState>({
    status: normalizedInitialStatus,
    q: "",
    tag: "",
    category: "",
    platform: "",
    priority: "",
    sort: "updated_desc",
    page: initialMeta.page || 1,
  });

  const [searchInput, setSearchInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "danger" | "warning" | "info";
    message: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Modals & Right-side detail drawer
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [discoveryModalOpen, setDiscoveryModalOpen] = useState(false);
  const [selectedIdea, setSelectedIdea] = useState<IdeaItem | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<IdeaItem | null>(null);

  // Track saved source keys across current list + session saves to prevent duplicate clicks
  const [extraSavedSourceKeys, setExtraSavedSourceKeys] = useState<string[]>([]);
  const savedSourceKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const item of items) {
      if (item.source_key && item.archived_at === null) {
        keys.add(item.source_key.toLowerCase());
      }
    }
    for (const key of extraSavedSourceKeys) {
      keys.add(key.toLowerCase());
    }
    return keys;
  }, [items, extraSavedSourceKeys]);

  const abortRef = useRef<AbortController | null>(null);
  const filtersRef = useRef(filters);
  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  const fetchIdeas = useCallback(
    async (next: FilterState) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setListError(null);
      setFilters(next);

      try {
        const response = await listIdeas(
          workspace.id,
          {
            status: next.status,
            q: next.q || undefined,
            tag: next.tag || undefined,
            category: next.category || undefined,
            platform: next.platform || undefined,
            priority: next.priority || undefined,
            sort: next.sort,
            page: next.page,
            per_page: 25,
          },
          controller.signal,
        );
        if (controller.signal.aborted) {
          return;
        }
        setItems(response.data);
        setMeta(response.meta);
        setSelectedIdea((prev) => {
          if (!prev) {
            return null;
          }
          const refreshed = response.data.find((row) => row.id === prev.id);
          return refreshed ?? prev;
        });
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        if (err instanceof ApiClientError) {
          setListError(err.message);
        } else {
          setListError("Gagal memuat daftar ide. Silakan coba lagi.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [workspace.id],
  );

  // Debounced live search — triggers automatically without needing an Apply button.
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === filtersRef.current.q) {
      return;
    }

    const timer = window.setTimeout(() => {
      void fetchIdeas({
        ...filtersRef.current,
        q: trimmed,
        page: 1,
      });
    }, 260);

    return () => window.clearTimeout(timer);
  }, [searchInput, fetchIdeas]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const updateFilter = (patch: Partial<FilterState>) => {
    setFeedback(null);
    void fetchIdeas({
      ...filters,
      ...patch,
      page: patch.page ?? 1,
    });
  };

  const handleResetFilters = () => {
    setSearchInput("");
    setFeedback(null);
    void fetchIdeas({
      status: "active",
      q: "",
      tag: "",
      category: "",
      platform: "",
      priority: "",
      sort: "updated_desc",
      page: 1,
    });
  };

  const handleIdeaCreated = (created: IdeaItem) => {
    if (created.source_key) {
      const key = created.source_key.toLowerCase();
      setExtraSavedSourceKeys((prev) =>
        prev.includes(key) ? prev : [...prev, key],
      );
    }
    setFeedback({
      tone: "success",
      message: `Ide "${created.title}" berhasil disimpan ke Kotak Ide.`,
    });

    // If the user is viewing Converted or Archived tab, switch back to active so
    // they can see their newly saved idea immediately.
    const targetStatus: IdeaStatusFilter =
      filters.status === "archived" || filters.status === "converted"
        ? "active"
        : filters.status;

    void fetchIdeas({
      ...filters,
      status: targetStatus,
      page: 1,
    });
    router.refresh();
  };

  const handleIdeaUpdated = (updated: IdeaItem) => {
    setItems((prev) =>
      prev.map((row) => (row.id === updated.id ? updated : row)),
    );
    setSelectedIdea(updated);
    setFeedback({
      tone: "success",
      message: `Perubahan pada "${updated.title}" tersimpan.`,
    });
    router.refresh();
  };

  const handleArchiveToggle = async (idea: IdeaItem) => {
    setFeedback(null);
    setBusyId(idea.id);
    try {
      if (idea.archived_at) {
        const restored = await restoreIdea(workspace.id, idea.id);
        setFeedback({
          tone: "success",
          message: `Ide "${idea.title}" dipulihkan.`,
        });
        if (selectedIdea?.id === idea.id) {
          setSelectedIdea(restored);
        }
      } else {
        const archived = await archiveIdea(workspace.id, idea.id);
        setFeedback({
          tone: "info",
          message: `Ide "${idea.title}" dipindahkan ke arsip.`,
        });
        if (selectedIdea?.id === idea.id) {
          setSelectedIdea(archived);
        }
      }
      await fetchIdeas(filters);
      router.refresh();
    } catch (err) {
      setFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal memperbarui status arsip ide.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handlePermanentDelete = async (idea: IdeaItem) => {
    setFeedback(null);
    setBusyId(idea.id);
    try {
      await deleteIdeaPermanently(workspace.id, idea.id);
      setDeleteCandidate(null);
      if (selectedIdea?.id === idea.id) {
        setSelectedIdea(null);
      }
      setFeedback({
        tone: "info",
        message: `Ide "${idea.title}" dihapus permanen.`,
      });
      await fetchIdeas(filters);
      router.refresh();
    } catch (err) {
      setFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal menghapus ide secara permanen.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConvert = async (idea: IdeaItem) => {
    setFeedback(null);
    setBusyId(idea.id);
    try {
      const result = await convertIdea(workspace.id, idea.id);
      router.push(`/app/${workspace.id}/content/${result.content.id}`);
      router.refresh();
    } catch (err) {
      setFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal memindahkan ide ke produksi.",
      });
      setBusyId(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(meta.total / (meta.per_page || 25)));
  const hasSearchOrFacetFilter =
    filters.q !== "" ||
    filters.tag !== "" ||
    filters.category !== "" ||
    filters.platform !== "" ||
    filters.priority !== "";
  const isFilteredEmpty =
    hasSearchOrFacetFilter || filters.status !== "active";

  return (
    <div className="space-y-5">
      {/* Compact Page Heading */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[28px]">
            Kotak Ide
          </h1>
          <p className="mt-1 text-sm text-muted">
            Simpan konsep, hook pembuka, dan prioritas sebelum mulai produksi.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {discoveryState === "dismissed" ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                writeDiscoveryState(discoveryKey, "open");
              }}
            >
              <CompassIcon className="h-[18px] w-[18px] text-app-accent" />
              <span>Temukan ide</span>
            </Button>
          ) : null}

          {canEdit ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setCreateModalOpen(true)}
            >
              <PlusIcon className="h-[18px] w-[18px]" />
              <span>Tambah ide</span>
            </Button>
          ) : null}
        </div>
      </div>

      {!canEdit ? (
        <AlertBanner
          tone="info"
          message="Anda masuk sebagai Viewer di workspace ini. Anda dapat melihat ide dan rekomendasi, tetapi tidak dapat menambah atau mengubah data."
        />
      ) : null}

      {/* Branded Idea Discovery Section */}
      <IdeaDiscoveryPanel
        workspaceId={workspace.id}
        canEdit={canEdit}
        panelState={discoveryState}
        initialData={initialRecommendations}
        initialError={initialRecommendationsError}
        savedSourceKeys={savedSourceKeys}
        onChangePanelState={(next) => writeDiscoveryState(discoveryKey, next)}
        onOpenDiscoveryModal={() => setDiscoveryModalOpen(true)}
        onIdeaSaved={handleIdeaCreated}
      />

      {feedback ? (
        <AlertBanner tone={feedback.tone} message={feedback.message} />
      ) : null}

      {/* Borderless Tabs + Live Search, Filters, Sort & View Toggle */}
      <section aria-label="Daftar ide tersimpan" className="space-y-4">
        <div className="flex flex-col gap-3 border-b border-border sm:flex-row sm:items-end sm:justify-between">
          <div
            role="tablist"
            aria-label="Filter status ide"
            className="-mb-px flex items-center gap-1 overflow-x-auto"
          >
            {STATUS_TABS.map((tab) => {
              const active = filters.status === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => updateFilter({ status: tab.value, page: 1 })}
                  className={`relative whitespace-nowrap px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? "text-app-accent"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  <span>{tab.label}</span>
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-app-accent"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          <p className="pb-2 text-[13px] text-muted tabular-nums">
            {meta.total} ide
            {filters.status === "archived" ? " di arsip" : ""}
          </p>
        </div>

        {/* Inline flat controls (no wrapping card, no Apply button) */}
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative min-w-0 flex-1 lg:max-w-sm">
            <label htmlFor="ideas-live-search" className="sr-only">
              Cari ide
            </label>
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="ideas-live-search"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari judul, hook, atau catatan..."
              className="h-9 w-full rounded-[8px] border border-border bg-surface pr-8 pl-9 text-sm text-ink placeholder:text-muted/75 transition-colors focus:border-app-accent"
            />
            {searchInput ? (
              <button
                type="button"
                aria-label="Hapus kata kunci pencarian"
                onClick={() => {
                  setSearchInput("");
                  if (filters.q !== "") {
                    updateFilter({ q: "", page: 1 });
                  }
                }}
                className="absolute top-1/2 right-2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-muted hover:bg-canvas hover:text-ink cursor-pointer"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="ideas-filter-category" className="sr-only">
              Filter kategori
            </label>
            <select
              id="ideas-filter-category"
              value={filters.category}
              onChange={(e) =>
                updateFilter({
                  category: e.target.value as IdeaCategory | "",
                  page: 1,
                })
              }
              className="h-9 rounded-[8px] border border-border bg-surface px-2.5 text-[13px] text-ink focus:border-app-accent cursor-pointer"
            >
              <option value="">Semua kategori</option>
              {IDEA_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <label htmlFor="ideas-filter-platform" className="sr-only">
              Filter platform
            </label>
            <select
              id="ideas-filter-platform"
              value={filters.platform}
              onChange={(e) =>
                updateFilter({
                  platform: e.target.value as IdeaPlatform | "",
                  page: 1,
                })
              }
              className="h-9 rounded-[8px] border border-border bg-surface px-2.5 text-[13px] text-ink focus:border-app-accent cursor-pointer"
            >
              <option value="">Semua platform</option>
              {IDEA_PLATFORM_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <label htmlFor="ideas-filter-priority" className="sr-only">
              Filter prioritas
            </label>
            <select
              id="ideas-filter-priority"
              value={filters.priority}
              onChange={(e) =>
                updateFilter({
                  priority: e.target.value as IdeaPriority | "",
                  page: 1,
                })
              }
              className="h-9 rounded-[8px] border border-border bg-surface px-2.5 text-[13px] text-ink focus:border-app-accent cursor-pointer"
            >
              <option value="">Semua prioritas</option>
              {IDEA_PRIORITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Prioritas: {opt.label}
                </option>
              ))}
            </select>

            <label htmlFor="ideas-sort" className="sr-only">
              Urutkan ide
            </label>
            <select
              id="ideas-sort"
              value={filters.sort}
              onChange={(e) =>
                updateFilter({
                  sort: e.target.value as IdeaSortOption,
                  page: 1,
                })
              }
              className="h-9 rounded-[8px] border border-border bg-surface px-2.5 text-[13px] text-ink focus:border-app-accent cursor-pointer"
            >
              {IDEA_SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* Grid / List View Switcher (persisted per user) */}
            <div
              role="group"
              aria-label="Mode tampilan daftar ide"
              className="inline-flex h-9 items-center rounded-[8px] border border-border bg-surface p-0.5"
            >
              <button
                type="button"
                aria-pressed={viewMode === "grid"}
                aria-label="Tampilan grid"
                title="Tampilan grid"
                onClick={() => writeIdeaView(viewKey, "grid")}
                className={`inline-flex h-7 w-8 items-center justify-center rounded-[6px] transition-colors cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-app-accent/12 text-app-accent"
                    : "text-muted hover:text-ink"
                }`}
              >
                <LayoutGridIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "list"}
                aria-label="Tampilan daftar"
                title="Tampilan daftar"
                onClick={() => writeIdeaView(viewKey, "list")}
                className={`inline-flex h-7 w-8 items-center justify-center rounded-[6px] transition-colors cursor-pointer ${
                  viewMode === "list"
                    ? "bg-app-accent/12 text-app-accent"
                    : "text-muted hover:text-ink"
                }`}
              >
                <ListIcon className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Active tag or facet reset strip */}
        {hasSearchOrFacetFilter ? (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {filters.tag ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-app-accent/30 bg-app-accent/10 px-2.5 py-0.5 font-medium text-app-accent">
                <span>#{filters.tag}</span>
                <button
                  type="button"
                  aria-label={`Hapus filter tag ${filters.tag}`}
                  onClick={() => updateFilter({ tag: "", page: 1 })}
                  className="hover:text-ink cursor-pointer"
                >
                  <XIcon className="h-3 w-3" />
                </button>
              </span>
            ) : null}

            <button
              type="button"
              onClick={handleResetFilters}
              className="font-medium text-muted underline-offset-2 hover:text-ink hover:underline cursor-pointer"
            >
              Reset filter
            </button>
          </div>
        ) : null}

        {/* Content states: Error / Loading / Empty / List or Grid */}
        {listError ? (
          <ErrorState
            title="Gagal memuat kotak ide"
            message={listError}
            onRetry={() => void fetchIdeas(filters)}
          />
        ) : loading ? (
          <IdeaListSkeleton viewMode={viewMode} />
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[10px] border border-border bg-surface px-5 py-8 text-center">
            <LightbulbIcon className="h-6 w-6 text-muted" />
            <h2 className="mt-2.5 text-[15px] font-semibold text-ink">
              {isFilteredEmpty
                ? "Tidak ada ide yang cocok"
                : "Kotak ide masih kosong"}
            </h2>
            <p className="mt-1 max-w-md text-sm text-muted">
              {isFilteredEmpty
                ? "Coba ubah kata kunci pencarian, kategori, platform, atau pindah ke tab lainnya."
                : "Tambahkan ide konten pertamamu atau simpan saran dari rekomendasi di atas."}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {isFilteredEmpty ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleResetFilters}
                >
                  Reset filter
                </Button>
              ) : (
                <>
                  {canEdit ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => setCreateModalOpen(true)}
                    >
                      <PlusIcon className="h-4 w-4" />
                      <span>Tambah ide</span>
                    </Button>
                  ) : null}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setDiscoveryModalOpen(true)}
                  >
                    <CompassIcon className="h-4 w-4 text-app-accent" />
                    <span>Temukan ide</span>
                  </Button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <IdeaListViews
              items={items}
              viewMode={viewMode}
              workspaceId={workspace.id}
              timezone={workspace.timezone}
              canEdit={canEdit}
              busyId={busyId}
              onSelectIdea={(idea) => setSelectedIdea(idea)}
              onTagClick={(tag) => updateFilter({ tag, page: 1 })}
              onConvert={(idea) => void handleConvert(idea)}
              onArchiveToggle={(idea) => void handleArchiveToggle(idea)}
              onRequestDelete={(idea) => setDeleteCandidate(idea)}
            />

            {totalPages > 1 ? (
              <div className="flex items-center justify-between border-t border-border pt-3">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={filters.page <= 1 || loading}
                  onClick={() =>
                    updateFilter({ page: Math.max(1, filters.page - 1) })
                  }
                >
                  Sebelumnya
                </Button>
                <span className="text-xs text-muted tabular-nums">
                  Halaman {meta.page} dari {totalPages}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={filters.page >= totalPages || loading}
                  onClick={() =>
                    updateFilter({
                      page: Math.min(totalPages, filters.page + 1),
                    })
                  }
                >
                  Berikutnya
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </section>

      {/* Create Idea Modal */}
      <IdeaCreateModal
        open={createModalOpen}
        workspaceId={workspace.id}
        onClose={() => setCreateModalOpen(false)}
        onCreated={handleIdeaCreated}
      />

      {/* Idea Discovery Modal */}
      <IdeaDiscoveryModal
        open={discoveryModalOpen}
        workspaceId={workspace.id}
        canEdit={canEdit}
        savedSourceKeys={savedSourceKeys}
        onClose={() => setDiscoveryModalOpen(false)}
        onIdeaSaved={handleIdeaCreated}
      />

      {/* Right-Side Idea Detail & Edit Drawer */}
      <IdeaDetailDrawer
        idea={selectedIdea}
        workspaceId={workspace.id}
        timezone={workspace.timezone}
        canEdit={canEdit}
        busy={selectedIdea !== null && busyId === selectedIdea.id}
        onClose={() => setSelectedIdea(null)}
        onUpdated={handleIdeaUpdated}
        onRefreshList={() => fetchIdeas(filters)}
        onConvert={handleConvert}
        onArchiveToggle={handleArchiveToggle}
        onPermanentDelete={handlePermanentDelete}
      />

      {/* Permanent Delete Confirmation Modal */}
      <ModalDialog
        open={deleteCandidate !== null}
        onClose={() => {
          if (busyId === null) {
            setDeleteCandidate(null);
          }
        }}
        title="Hapus ide secara permanen?"
        description="Ide yang dihapus tidak dapat dipulihkan. Jika masih mungkin dipakai nanti, gunakan fitur arsip."
        maxWidthClass="max-w-md"
      >
        {deleteCandidate ? (
          <div className="space-y-4">
            <div className="rounded-[8px] border border-border bg-canvas px-3.5 py-2.5 text-sm font-medium text-ink">
              {deleteCandidate.title}
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={busyId !== null}
                onClick={() => setDeleteCandidate(null)}
              >
                Batal
              </Button>
              <Button
                variant="danger"
                size="sm"
                disabled={busyId !== null}
                onClick={() => void handlePermanentDelete(deleteCandidate)}
              >
                {busyId === deleteCandidate.id
                  ? "Menghapus..."
                  : "Hapus permanen"}
              </Button>
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </div>
  );
}
