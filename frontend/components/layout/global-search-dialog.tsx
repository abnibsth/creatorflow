"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";

import {
  BarChart3Icon,
  CalendarIcon,
  ClapperboardIcon,
  CornerDownLeftIcon,
  FileTextIcon,
  FolderOpenIcon,
  LayoutDashboardIcon,
  LightbulbIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  XIcon,
} from "@/components/ui/icons";
import { listAssets, listContents, listIdeas } from "@/lib/api/client";
import type { AssetItem, ContentItem, IdeaItem } from "@/lib/api/types";
import { CONTENT_STAGE_LABELS } from "@/lib/production-meta";
import { formatBytes } from "@/lib/timezones";
import type { QuickCreateMode } from "./workspace-actions-context";

interface GlobalSearchDialogProps {
  open: boolean;
  workspaceId: string;
  workspaceName: string;
  canEdit: boolean;
  onClose: () => void;
  onQuickCreate: (mode: QuickCreateMode) => void;
}

interface SearchCommandItem {
  id: string;
  group: string;
  label: string;
  meta?: string;
  icon: ReactNode;
  run: () => void;
}

function GlobalSearchInner({
  workspaceId,
  workspaceName,
  canEdit,
  onClose,
  onQuickCreate,
}: Omit<GlobalSearchDialogProps, "open">) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [contents, setContents] = useState<ContentItem[]>([]);
  const [ideas, setIdeas] = useState<IdeaItem[]>([]);
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    inputRef.current?.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      abortRef.current?.abort();
    };
  }, []);

  const handleQueryChange = (nextValue: string) => {
    setQuery(nextValue);
    setActiveIndex(0);
    setSearchError(null);

    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    abortRef.current?.abort();

    const trimmed = nextValue.trim();
    if (!trimmed) {
      setContents([]);
      setIdeas([]);
      setAssets([]);
      setSearching(false);
      return;
    }

    setSearching(true);
    timerRef.current = setTimeout(() => {
      const controller = new AbortController();
      abortRef.current = controller;

      void Promise.all([
        listContents(
          workspaceId,
          { q: trimmed, archived: "false", per_page: 5 },
          controller.signal,
        ),
        listIdeas(
          workspaceId,
          { q: trimmed, status: "active", per_page: 4 },
          controller.signal,
        ),
        listAssets(
          workspaceId,
          { q: trimmed, per_page: 4 },
          controller.signal,
        ),
      ])
        .then(([contentRes, ideaRes, assetRes]) => {
          if (controller.signal.aborted) {
            return;
          }
          setContents(contentRes.data);
          setIdeas(ideaRes.data);
          setAssets(assetRes.data);
          setSearching(false);
        })
        .catch(() => {
          if (controller.signal.aborted) {
            return;
          }
          setSearchError("Sebagian hasil tidak dapat dimuat. Coba kata kunci lain.");
          setSearching(false);
        });
    }, 220);
  };

  const items = useMemo<SearchCommandItem[]>(() => {
    const trimmed = query.trim().toLowerCase();
    const navigate = (href: string) => {
      onClose();
      router.push(href);
    };

    const list: SearchCommandItem[] = [];

    if (trimmed) {
      for (const content of contents) {
        list.push({
          id: `content-${content.id}`,
          group: "Konten Produksi",
          label: content.title,
          meta: CONTENT_STAGE_LABELS[content.stage],
          icon: <ClapperboardIcon className="h-[18px] w-[18px] text-muted" />,
          run: () => navigate(`/app/${workspaceId}/content/${content.id}`),
        });
      }

      for (const idea of ideas) {
        list.push({
          id: `idea-${idea.id}`,
          group: "Kotak Ide",
          label: idea.title,
          meta: idea.converted_content_id ? "Masuk produksi" : "Belum digarap",
          icon: <LightbulbIcon className="h-[18px] w-[18px] text-muted" />,
          run: () => navigate(`/app/${workspaceId}/ideas`),
        });
      }

      for (const asset of assets) {
        list.push({
          id: `asset-${asset.id}`,
          group: "Pustaka Media",
          label: asset.filename,
          meta: formatBytes(asset.bytes),
          icon: <FolderOpenIcon className="h-[18px] w-[18px] text-muted" />,
          run: () => navigate(`/app/${workspaceId}/media`),
        });
      }
    }

    const staticActions: Array<SearchCommandItem & { keywords: string }> = [
      ...(canEdit
        ? [
            {
              id: "action-create-content",
              group: "Aksi Cepat",
              label: "Buat konten baru",
              meta: "Produksi",
              keywords: "buat konten baru tambah produksi video",
              icon: <PlusIcon className="h-[18px] w-[18px] text-app-accent" />,
              run: () => {
                onClose();
                onQuickCreate("content");
              },
            },
            {
              id: "action-create-idea",
              group: "Aksi Cepat",
              label: "Tangkap ide baru",
              meta: "Kotak Ide",
              keywords: "buat ide baru tambah topik konsep",
              icon: <LightbulbIcon className="h-[18px] w-[18px] text-app-accent" />,
              run: () => {
                onClose();
                onQuickCreate("idea");
              },
            },
          ]
        : []),
      {
        id: "nav-overview",
        group: "Navigasi",
        label: "Ringkasan",
        meta: workspaceName,
        keywords: "ringkasan dashboard overview beranda",
        icon: <LayoutDashboardIcon className="h-[18px] w-[18px] text-muted" />,
        run: () => navigate(`/app/${workspaceId}/overview`),
      },
      {
        id: "nav-ideas",
        group: "Navigasi",
        label: "Kotak Ide",
        meta: "Workspace",
        keywords: "kotak ide ideas konsep referensi",
        icon: <LightbulbIcon className="h-4 w-4 text-muted" />,
        run: () => navigate(`/app/${workspaceId}/ideas`),
      },
      {
        id: "nav-content",
        group: "Navigasi",
        label: "Produksi",
        meta: "Workspace",
        keywords: "produksi board daftar konten pipeline",
        icon: <ClapperboardIcon className="h-4 w-4 text-muted" />,
        run: () => navigate(`/app/${workspaceId}/content`),
      },
      {
        id: "nav-calendar",
        group: "Navigasi",
        label: "Kalender",
        meta: "Workspace",
        keywords: "kalender jadwal publikasi tiktok shorts reels",
        icon: <CalendarIcon className="h-[18px] w-[18px] text-muted" />,
        run: () => navigate(`/app/${workspaceId}/calendar`),
      },
      {
        id: "nav-scripts",
        group: "Navigasi",
        label: "Studio Naskah",
        meta: "Studio",
        keywords: "studio naskah script hook scene cta",
        icon: <FileTextIcon className="h-[18px] w-[18px] text-muted" />,
        run: () =>
          navigate(`/app/${workspaceId}/content?stage=scripting&view=list`),
      },
      {
        id: "nav-media",
        group: "Navigasi",
        label: "Pustaka Media",
        meta: "Studio",
        keywords: "pustaka media aset upload gambar audio video",
        icon: <FolderOpenIcon className="h-[18px] w-[18px] text-muted" />,
        run: () => navigate(`/app/${workspaceId}/media`),
      },
      {
        id: "nav-analytics",
        group: "Navigasi",
        label: "Analitik",
        meta: "Performa",
        keywords: "analitik metrik performa views likes snapshot",
        icon: <BarChart3Icon className="h-[18px] w-[18px] text-muted" />,
        run: () => navigate(`/app/${workspaceId}/analytics`),
      },
      {
        id: "nav-settings",
        group: "Navigasi",
        label: "Pengaturan",
        meta: "Preferensi",
        keywords: "pengaturan akun profil workspace zona waktu",
        icon: <SettingsIcon className="h-[18px] w-[18px] text-muted" />,
        run: () => navigate(`/app/${workspaceId}/settings`),
      },
    ];

    for (const action of staticActions) {
      if (
        !trimmed ||
        action.label.toLowerCase().includes(trimmed) ||
        action.keywords.includes(trimmed)
      ) {
        list.push(action);
      }
    }

    return list;
  }, [
    assets,
    canEdit,
    contents,
    ideas,
    onClose,
    onQuickCreate,
    query,
    router,
    workspaceId,
    workspaceName,
  ]);

  const safeActiveIndex =
    items.length > 0 ? Math.min(activeIndex, items.length - 1) : 0;

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (items.length === 0) {
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % items.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      items[safeActiveIndex]?.run();
    }
  };

  const grouped = useMemo(() => {
    const groups: Array<{ name: string; entries: Array<{ item: SearchCommandItem; flatIndex: number }> }> = [];
    const map = new Map<string, Array<{ item: SearchCommandItem; flatIndex: number }>>();

    items.forEach((item, flatIndex) => {
      let bucket = map.get(item.group);
      if (!bucket) {
        bucket = [];
        map.set(item.group, bucket);
        groups.push({ name: item.group, entries: bucket });
      }
      bucket.push({ item, flatIndex });
    });

    return groups;
  }, [items]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh] sm:pt-[14vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Pencarian cepat workspace"
      onKeyDown={handleKeyDown}
    >
      <button
        type="button"
        aria-label="Tutup pencarian"
        className="fixed inset-0 bg-ink/40"
        onClick={onClose}
      />

      <div className="relative z-10 flex w-full max-w-xl flex-col overflow-hidden rounded-[12px] border border-border bg-surface shadow-xl">
        <div className="flex items-center gap-2.5 border-b border-border px-3.5 py-3">
          <SearchIcon className="h-[18px] w-[18px] shrink-0 text-muted" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="Cari konten, ide, aset media, atau lompat ke halaman..."
            aria-label="Cari di workspace"
            aria-autocomplete="list"
            className="w-full bg-transparent text-sm text-ink placeholder:text-muted/75 focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => handleQueryChange("")}
              aria-label="Bersihkan kata kunci"
              className="rounded p-1 text-muted hover:bg-canvas hover:text-ink cursor-pointer"
            >
              <XIcon className="h-3.5 w-3.5" />
            </button>
          ) : null}
          <kbd className="hidden rounded border border-border bg-canvas px-1.5 py-0.5 text-[11px] font-medium text-muted sm:inline-block">
            ESC
          </kbd>
        </div>

        <div
          role="listbox"
          aria-label="Hasil pencarian"
          className="max-h-[58vh] overflow-y-auto p-2"
        >
          {searching ? (
            <p className="px-3 py-2 text-xs text-muted">
              Mencari di {workspaceName}...
            </p>
          ) : null}

          {searchError ? (
            <p role="alert" className="px-3 py-2 text-xs text-danger">
              {searchError}
            </p>
          ) : null}

          {!searching && items.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <p className="text-sm font-medium text-ink">
                Tidak ada hasil untuk &ldquo;{query.trim()}&rdquo;
              </p>
              <p className="mt-1 text-xs text-muted">
                Coba kata kunci lain atau buat konten baru langsung dari menu cepat.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {grouped.map((group) => (
                <div key={group.name}>
                  <p className="px-2.5 py-1 text-[11px] font-medium text-muted">
                    {group.name}
                  </p>
                  <ul className="space-y-0.5">
                    {group.entries.map(({ item, flatIndex }) => {
                      const active = flatIndex === safeActiveIndex;
                      return (
                        <li key={item.id} role="option" aria-selected={active}>
                          <button
                            type="button"
                            onMouseEnter={() => setActiveIndex(flatIndex)}
                            onClick={item.run}
                            className={`flex w-full items-center justify-between gap-3 rounded-[8px] px-2.5 py-2 text-left text-sm transition-colors cursor-pointer ${
                              active
                                ? "bg-app-accent/10 text-ink"
                                : "text-ink hover:bg-canvas"
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              {item.icon}
                              <span className="truncate font-medium">
                                {item.label}
                              </span>
                            </span>
                            {item.meta ? (
                              <span className="shrink-0 text-xs text-muted">
                                {item.meta}
                              </span>
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-canvas px-3.5 py-2 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <CornerDownLeftIcon className="h-3 w-3" />
            <span>Enter untuk buka · ↑↓ untuk navigasi</span>
          </span>
          <span className="hidden sm:inline">Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}

export function GlobalSearchDialog(props: GlobalSearchDialogProps) {
  if (!props.open) {
    return null;
  }

  return (
    <GlobalSearchInner
      workspaceId={props.workspaceId}
      workspaceName={props.workspaceName}
      canEdit={props.canEdit}
      onClose={props.onClose}
      onQuickCreate={props.onQuickCreate}
    />
  );
}
