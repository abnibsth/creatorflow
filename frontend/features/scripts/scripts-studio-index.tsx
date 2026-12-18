"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { Button } from "@/components/ui/button";
import {
  ArrowRightIcon,
  BookOpenIcon,
  ClockIcon,
  ExternalLinkIcon,
  FileTextIcon,
  LayoutListIcon,
  LightbulbIcon,
  PlusIcon,
  SearchIcon,
  XIcon,
} from "@/components/ui/icons";
import { ErrorState, LoadingSkeleton } from "@/components/ui/state-panel";
import { StatusBadge } from "@/components/ui/status-badge";
import { PlatformTag } from "@/features/calendar/platform-badge";
import { listScripts } from "@/lib/api/client";
import {
  ApiClientError,
  type ApiMeta,
  type Platform,
  type ScriptListItem,
  type ScriptSortOption,
  type ScriptStatus,
  type WorkspaceSummary,
} from "@/lib/api/types";
import {
  CONTENT_FORMAT_LABELS,
  CONTENT_STAGE_LABELS,
  CONTENT_STAGE_TONES,
  PLATFORM_OPTIONS,
  formatDateTimeInTimezone,
} from "@/lib/production-meta";
import {
  ScriptCreateModal,
  type CreateScriptTab,
} from "./script-create-modal";
import {
  SCRIPT_STATUS_LABELS,
  SCRIPT_STATUS_STYLES,
  estimateReadingSeconds,
  formatDurationCompact,
  getServerReadingWpm,
  readReadingWpm,
  subscribeReadingWpm,
  wpmStorageKey,
} from "./script-templates";

interface ScriptsStudioIndexProps {
  userId: string;
  workspace: WorkspaceSummary;
  initialItems: ScriptListItem[];
  initialMeta: ApiMeta;
  initialError?: string | null;
}

const STATUS_TABS: ReadonlyArray<{
  value: ScriptStatus | "all";
  label: string;
}> = [
  { value: "all", label: "Semua" },
  { value: "drafting", label: "Draf naskah" },
  { value: "empty", label: "Belum ditulis" },
  { value: "in_production", label: "Masuk produksi" },
  { value: "ready", label: "Siap / Selesai" },
];

const SORT_OPTIONS: ReadonlyArray<{
  value: ScriptSortOption;
  label: string;
}> = [
  { value: "updated_desc", label: "Terbaru diubah" },
  { value: "created_desc", label: "Terbaru dibuat" },
  { value: "title_asc", label: "Judul A–Z" },
  { value: "duration_desc", label: "Durasi terpanjang" },
];

export function ScriptsStudioIndex({
  userId,
  workspace,
  initialItems,
  initialMeta,
  initialError = null,
}: ScriptsStudioIndexProps) {
  const router = useRouter();
  const canEdit = workspace.role === "owner" || workspace.role === "editor";

  const wpmKey = wpmStorageKey(userId);
  const subscribeWpm = useCallback(
    (cb: () => void) => subscribeReadingWpm(wpmKey, cb),
    [wpmKey],
  );
  const getWpmSnapshot = useCallback(() => readReadingWpm(wpmKey), [wpmKey]);
  const readingWpm = useSyncExternalStore(
    subscribeWpm,
    getWpmSnapshot,
    getServerReadingWpm,
  );

  const [items, setItems] = useState<ScriptListItem[]>(initialItems);
  const [meta, setMeta] = useState<ApiMeta>(initialMeta);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(initialError);

  const [searchInput, setSearchInput] = useState("");
  const [statusFilter, setStatusFilter] = useState<ScriptStatus | "all">("all");
  const [platformFilter, setPlatformFilter] = useState<Platform | "">("");
  const [sortBy, setSortBy] = useState<ScriptSortOption>("updated_desc");

  const [createModal, setCreateModal] = useState<{
    open: boolean;
    tab: CreateScriptTab;
  }>({ open: false, tab: "blank" });

  const abortRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchScripts = useCallback(
    async (params: {
      q: string;
      status: ScriptStatus | "all";
      platform: Platform | "";
      sort: ScriptSortOption;
    }) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setLoadError(null);

      try {
        const res = await listScripts(
          workspace.id,
          {
            q: params.q.trim() || undefined,
            status: params.status === "all" ? undefined : params.status,
            platform: params.platform || undefined,
            sort: params.sort,
            page: 1,
            per_page: 100,
          },
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setItems(res.data);
          setMeta(res.meta);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setLoadError(
            err instanceof ApiClientError
              ? err.message
              : "Gagal memuat daftar naskah.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [workspace.id],
  );

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    debounceRef.current = setTimeout(() => {
      void fetchScripts({
        q: value,
        status: statusFilter,
        platform: platformFilter,
        sort: sortBy,
      });
    }, 260);
  };

  const handleStatusChange = (nextStatus: ScriptStatus | "all") => {
    setStatusFilter(nextStatus);
    void fetchScripts({
      q: searchInput,
      status: nextStatus,
      platform: platformFilter,
      sort: sortBy,
    });
  };

  const handlePlatformChange = (nextPlatform: Platform | "") => {
    setPlatformFilter(nextPlatform);
    void fetchScripts({
      q: searchInput,
      status: statusFilter,
      platform: nextPlatform,
      sort: sortBy,
    });
  };

  const handleSortChange = (nextSort: ScriptSortOption) => {
    setSortBy(nextSort);
    void fetchScripts({
      q: searchInput,
      status: statusFilter,
      platform: platformFilter,
      sort: nextSort,
    });
  };

  const resetFilters = () => {
    setSearchInput("");
    setStatusFilter("all");
    setPlatformFilter("");
    setSortBy("updated_desc");
    void fetchScripts({
      q: "",
      status: "all",
      platform: "",
      sort: "updated_desc",
    });
  };

  const hasActiveFilters =
    searchInput.trim() !== "" ||
    statusFilter !== "all" ||
    platformFilter !== "" ||
    sortBy !== "updated_desc";

  return (
    <div className="space-y-5">
      {/* Compact Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[26px] font-semibold leading-tight tracking-tight text-ink sm:text-[28px]">
            Studio Naskah
          </h1>
          <p className="mt-1 text-sm text-muted">
            Tulis hook, narasi utama, CTA, dan storyboard adegan sebelum masuk produksi.
          </p>
        </div>

        {canEdit ? (
          <Button
            variant="primary"
            size="sm"
            onClick={() => setCreateModal({ open: true, tab: "blank" })}
          >
            <PlusIcon className="h-4 w-4" />
            <span>Naskah baru</span>
          </Button>
        ) : null}
      </div>

      {/* Compact Quick-Start Options */}
      {canEdit ? (
        <section
          aria-label="Mulai cepat naskah"
          className="grid gap-2.5 sm:grid-cols-3"
        >
          <button
            type="button"
            onClick={() => setCreateModal({ open: true, tab: "blank" })}
            className="group flex items-center gap-3 rounded-[10px] border border-border bg-surface px-4 py-3 text-left transition-colors hover:border-app-accent/45 hover:bg-app-accent/[0.025] cursor-pointer"
          >
            <FileTextIcon className="h-[18px] w-[18px] shrink-0 text-app-accent" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink group-hover:text-app-accent">
                Naskah kosong
              </p>
              <p className="truncate text-xs text-muted">
                Mulai menulis dari kanvas bersih
              </p>
            </div>
            <ArrowRightIcon className="h-4 w-4 shrink-0 text-muted/60 transition-transform group-hover:translate-x-0.5 group-hover:text-app-accent" />
          </button>

          <button
            type="button"
            onClick={() => setCreateModal({ open: true, tab: "idea" })}
            className="group flex items-center gap-3 rounded-[10px] border border-border bg-surface px-4 py-3 text-left transition-colors hover:border-app-accent/45 hover:bg-app-accent/[0.025] cursor-pointer"
          >
            <LightbulbIcon className="h-[18px] w-[18px] shrink-0 text-app-accent" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink group-hover:text-app-accent">
                Dari Kotak Ide
              </p>
              <p className="truncate text-xs text-muted">
                Lanjutkan ide &amp; hook yang tersimpan
              </p>
            </div>
            <ArrowRightIcon className="h-4 w-4 shrink-0 text-muted/60 transition-transform group-hover:translate-x-0.5 group-hover:text-app-accent" />
          </button>

          <button
            type="button"
            onClick={() => setCreateModal({ open: true, tab: "template" })}
            className="group flex items-center gap-3 rounded-[10px] border border-border bg-surface px-4 py-3 text-left transition-colors hover:border-app-accent/45 hover:bg-app-accent/[0.025] cursor-pointer"
          >
            <BookOpenIcon className="h-[18px] w-[18px] shrink-0 text-app-accent" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink group-hover:text-app-accent">
                Template naskah
              </p>
              <p className="truncate text-xs text-muted">
                6 struktur &amp; storyboard siap edit
              </p>
            </div>
            <ArrowRightIcon className="h-4 w-4 shrink-0 text-muted/60 transition-transform group-hover:translate-x-0.5 group-hover:text-app-accent" />
          </button>
        </section>
      ) : null}

      {/* Clean Borderless Writing Filter Bar */}
      <div className="space-y-3 border-b border-border pb-3.5">
        {/* Script status tabs */}
        <div
          role="tablist"
          aria-label="Filter status naskah"
          className="flex flex-wrap items-center gap-1"
        >
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleStatusChange(tab.value)}
                className={`h-8 rounded-[8px] px-3 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-ink text-white"
                    : "text-muted hover:bg-surface hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Search, platform, sort */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative min-w-0 flex-1 sm:max-w-sm">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Cari judul, hook, atau isi naskah..."
              className="h-9 w-full rounded-[8px] border border-border bg-surface pr-8 pl-9 text-sm text-ink placeholder:text-muted/70 focus:border-app-accent focus:outline-none"
            />
            {searchInput ? (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => handleSearchChange("")}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="scripts-platform-filter">
              Filter platform naskah
            </label>
            <select
              id="scripts-platform-filter"
              value={platformFilter}
              onChange={(e) =>
                handlePlatformChange(e.target.value as Platform | "")
              }
              className="h-9 rounded-[8px] border border-border bg-surface px-2.5 text-xs font-medium text-ink"
            >
              <option value="">Semua platform</option>
              {PLATFORM_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <label className="sr-only" htmlFor="scripts-sort">
              Urutkan naskah
            </label>
            <select
              id="scripts-sort"
              value={sortBy}
              onChange={(e) =>
                handleSortChange(e.target.value as ScriptSortOption)
              }
              className="h-9 rounded-[8px] border border-border bg-surface px-2.5 text-xs font-medium text-ink"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Script List */}
      {loadError ? (
        <ErrorState
          title="Gagal memuat daftar naskah"
          message={loadError}
          onRetry={() =>
            void fetchScripts({
              q: searchInput,
              status: statusFilter,
              platform: platformFilter,
              sort: sortBy,
            })
          }
        />
      ) : loading ? (
        <LoadingSkeleton rows={5} />
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[12px] border border-border bg-surface px-6 py-10 text-center">
          <FileTextIcon className="h-6 w-6 text-muted" />
          <p className="mt-2.5 text-sm font-semibold text-ink">
            {hasActiveFilters
              ? "Tidak ada naskah yang cocok dengan filter"
              : "Belum ada naskah di Studio Naskah"}
          </p>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-muted">
            {hasActiveFilters
              ? "Coba ganti kata kunci pencarian atau reset filter untuk melihat naskah lainnya."
              : "Mulai menulis naskah pertamamu dari kanvas kosong, template struktur, atau ide tersimpan di Kotak Ide."}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {hasActiveFilters ? (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                Reset filter
              </Button>
            ) : canEdit ? (
              <>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setCreateModal({ open: true, tab: "blank" })}
                >
                  <PlusIcon className="h-4 w-4" />
                  <span>Buat naskah pertama</span>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setCreateModal({ open: true, tab: "template" })
                  }
                >
                  Pilih template
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setCreateModal({ open: true, tab: "idea" })}
                >
                  Dari Kotak Ide
                </Button>
              </>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-muted">
            <span className="tabular-nums">
              Menampilkan {items.length} dari {meta.total} naskah
            </span>
            <span>Kecepatan baca acuan: {readingWpm} kata/mnt</span>
          </div>

          <div className="overflow-hidden rounded-[12px] border border-border bg-surface">
            <ul className="divide-y divide-border">
              {items.map((item) => {
                const readingSecs = estimateReadingSeconds(
                  item.word_count,
                  readingWpm,
                );
                const durationDisplay =
                  item.storyboard_duration_seconds > 0
                    ? formatDurationCompact(item.storyboard_duration_seconds)
                    : readingSecs > 0
                      ? `~${formatDurationCompact(readingSecs)}`
                      : null;

                return (
                  <li
                    key={item.content_id}
                    className="group flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-canvas/55 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <Link
                      href={`/app/${workspace.id}/scripts/${item.content_id}`}
                      className="min-w-0 flex-1 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-semibold leading-snug text-ink group-hover:text-app-accent">
                          {item.title}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${SCRIPT_STATUS_STYLES[item.script_status]}`}
                        >
                          {SCRIPT_STATUS_LABELS[item.script_status]}
                        </span>
                        <StatusBadge
                          tone={CONTENT_STAGE_TONES[item.stage]}
                          label={CONTENT_STAGE_LABELS[item.stage]}
                        />
                      </div>

                      {item.hook_preview ? (
                        <p className="line-clamp-1 text-xs text-muted">
                          {item.hook_preview}
                        </p>
                      ) : (
                        <p className="text-xs italic text-muted/75">
                          Belum ada isi naskah — klik untuk mulai menulis
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-0.5 text-xs text-muted">
                        <span>
                          {CONTENT_FORMAT_LABELS[item.format] ?? item.format}
                        </span>

                        {item.platforms && item.platforms.length > 0 ? (
                          <span className="inline-flex flex-wrap items-center gap-1">
                            {item.platforms.map((platform) => (
                              <PlatformTag
                                key={platform}
                                platform={platform}
                                compact
                              />
                            ))}
                          </span>
                        ) : null}

                        <span className="tabular-nums">
                          {item.word_count > 0
                            ? `${item.word_count.toLocaleString("id-ID")} kata`
                            : "0 kata"}
                        </span>

                        {durationDisplay ? (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <ClockIcon className="h-3.5 w-3.5" />
                            <span>{durationDisplay}</span>
                          </span>
                        ) : null}

                        {item.scene_count > 0 ? (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <LayoutListIcon className="h-3.5 w-3.5" />
                            <span>{item.scene_count} scene</span>
                          </span>
                        ) : null}

                        <span className="tabular-nums">
                          Diubah{" "}
                          {formatDateTimeInTimezone(
                            item.last_modified_at,
                            workspace.timezone,
                          )}
                        </span>
                      </div>
                    </Link>

                    <div className="flex shrink-0 items-center gap-2">
                      <Link
                        href={`/app/${workspace.id}/scripts/${item.content_id}`}
                        className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors hover:border-app-accent/45 hover:text-app-accent"
                      >
                        <FileTextIcon className="h-3.5 w-3.5" />
                        <span>{item.has_script ? "Buka editor" : "Tulis"}</span>
                      </Link>
                      <Link
                        href={`/app/${workspace.id}/content/${item.content_id}`}
                        title="Buka di Detail Konten Produksi"
                        aria-label={`Buka detail produksi ${item.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-border bg-surface text-muted transition-colors hover:bg-canvas hover:text-ink"
                      >
                        <ExternalLinkIcon className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {/* Create New Script Modal */}
      <ScriptCreateModal
        open={createModal.open}
        workspaceId={workspace.id}
        initialTab={createModal.tab}
        onClose={() => setCreateModal((prev) => ({ ...prev, open: false }))}
        onCreated={(contentId) => {
          setCreateModal((prev) => ({ ...prev, open: false }));
          router.push(`/app/${workspace.id}/scripts/${contentId}`);
        }}
      />
    </div>
  );
}
