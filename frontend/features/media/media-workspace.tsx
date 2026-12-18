"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import {
  ChevronRightIcon,
  FolderIcon,
  FolderInputIcon,
  FolderPlusIcon,
  HardDriveIcon,
  LayoutGridIcon,
  ListIcon,
  MoreHorizontalIcon,
  PenLineIcon,
  RotateCcwIcon,
  SearchIcon,
  StarIcon,
  Trash2Icon,
  UploadIcon,
  XIcon,
} from "@/components/ui/icons";
import { ErrorState } from "@/components/ui/state-panel";
import {
  bulkAssetsAction,
  deleteAsset,
  listAssets,
  listMediaFolders,
  restoreAsset,
  trashAsset,
  updateAsset,
} from "@/lib/api/client";
import {
  ApiClientError,
  type ApiMeta,
  type AssetItem,
  type AssetSortOption,
  type AssetStorageSnapshot,
  type MediaFolderItem,
  type WorkspaceSummary,
} from "@/lib/api/types";
import { formatBytes } from "@/lib/timezones";

import {
  DeleteFolderModal,
  FolderFormModal,
  MoveAssetsModal,
  RenameAssetModal,
} from "./folder-modals";
import { MediaGrid, MediaTable } from "./media-grid";
import { MediaPreviewModal } from "./media-preview-modal";
import {
  buildFolderBreadcrumbs,
  useMediaViewPreference,
} from "./media-utils";
import { UploadMediaModal } from "./upload-media-modal";

type MediaTabKey = "all" | "image" | "video" | "audio" | "favorites" | "trash";

const MEDIA_TABS: { key: MediaTabKey; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "image", label: "Gambar" },
  { key: "video", label: "Video" },
  { key: "audio", label: "Audio" },
  { key: "favorites", label: "Favorit" },
  { key: "trash", label: "Sampah" },
];

const SORT_OPTIONS: { value: AssetSortOption; label: string }[] = [
  { value: "latest", label: "Terbaru" },
  { value: "oldest", label: "Terlama" },
  { value: "name_asc", label: "Nama A–Z" },
  { value: "size_desc", label: "Ukuran terbesar" },
];

const PER_PAGE = 30;

interface ConfirmDialogState {
  mode: "trash" | "permanent_delete" | "bulk_trash" | "bulk_delete";
  asset?: AssetItem;
  assetIds?: string[];
  needsForce: boolean;
  error: string | null;
}

interface MediaWorkspaceProps {
  workspace: WorkspaceSummary;
  userId: string;
  initialItems: AssetItem[];
  initialMeta: ApiMeta;
  initialFolders: MediaFolderItem[];
  initialStorage: AssetStorageSnapshot;
}

function MediaLoadingSkeleton({ viewMode }: { viewMode: "grid" | "list" }) {
  if (viewMode === "list") {
    return (
      <div
        role="status"
        aria-label="Memuat pustaka media"
        className="overflow-hidden rounded-[10px] border border-border bg-surface"
      >
        <div className="divide-y divide-border/70">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="flex items-center gap-3 px-4 py-3">
              <div className="h-9 w-9 animate-pulse rounded-[7px] bg-border/60" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 w-44 animate-pulse rounded bg-border/60" />
                <div className="h-2.5 w-24 animate-pulse rounded bg-border/40" />
              </div>
              <div className="h-3 w-16 animate-pulse rounded bg-border/50" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-label="Memuat pustaka media"
      className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
    >
      {Array.from({ length: 10 }).map((_, idx) => (
        <div
          key={idx}
          className="overflow-hidden rounded-[10px] border border-border bg-surface"
        >
          <div className="aspect-[16/10] animate-pulse bg-border/50" />
          <div className="space-y-2 p-3">
            <div className="h-3.5 w-3/4 animate-pulse rounded bg-border/60" />
            <div className="h-2.5 w-1/2 animate-pulse rounded bg-border/40" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MediaWorkspace({
  workspace,
  userId,
  initialItems,
  initialMeta,
  initialFolders,
  initialStorage,
}: MediaWorkspaceProps) {
  const router = useRouter();
  const canEdit = workspace.role === "owner" || workspace.role === "editor";
  const [viewMode, setViewMode] = useMediaViewPreference(userId);

  const [items, setItems] = useState<AssetItem[]>(initialItems);
  const [meta, setMeta] = useState<ApiMeta>(initialMeta);
  const [folders, setFolders] = useState<MediaFolderItem[]>(initialFolders);
  const [storage, setStorage] = useState<AssetStorageSnapshot>(initialStorage);

  // Navigation & filter state
  const [activeTab, setActiveTab] = useState<MediaTabKey>("all");
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [sortBy, setSortBy] = useState<AssetSortOption>("latest");
  const [page, setPage] = useState(initialMeta.page || 1);

  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "danger" | "info" | "warning";
    message: string;
  } | null>(null);

  // Selection & folder UI
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [openFolderMenuId, setOpenFolderMenuId] = useState<string | null>(null);
  const [dragHoverFolderId, setDragHoverFolderId] = useState<string | "root" | null>(
    null,
  );

  // Desktop file drag-and-drop overlay
  const pageDragDepthRef = useRef(0);
  const [pageFileDragActive, setPageFileDragActive] = useState(false);

  // Modals state
  const [uploadModalState, setUploadModalState] = useState<{
    open: boolean;
    sessionKey: number;
    initialFiles: File[];
  }>({ open: false, sessionKey: 0, initialFiles: [] });

  const [folderFormState, setFolderFormState] = useState<{
    open: boolean;
    sessionKey: number;
    mode: "create" | "rename";
    folder: MediaFolderItem | null;
  }>({ open: false, sessionKey: 0, mode: "create", folder: null });

  const [deletingFolder, setDeletingFolder] = useState<MediaFolderItem | null>(
    null,
  );
  const [previewAsset, setPreviewAsset] = useState<AssetItem | null>(null);
  const [renamingAsset, setRenamingAsset] = useState<AssetItem | null>(null);
  const [moveModalState, setMoveModalState] = useState<{
    open: boolean;
    sessionKey: number;
    assetIds: string[];
    initialFolderId: string | null;
  }>({ open: false, sessionKey: 0, assetIds: [], initialFolderId: null });

  const [confirmState, setConfirmState] = useState<ConfirmDialogState | null>(
    null,
  );
  const [confirmBusy, setConfirmBusy] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Close folder card dropdown on outside click
  useEffect(() => {
    if (!openFolderMenuId) return;
    const close = () => setOpenFolderMenuId(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [openFolderMenuId]);

  // Cleanup pending search timer & in-flight list request on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current);
      }
    };
  }, []);

  const foldersById = useMemo(
    () => new Map(folders.map((folder) => [folder.id, folder])),
    [folders],
  );

  const breadcrumbs = useMemo(
    () => buildFolderBreadcrumbs(folders, currentFolderId),
    [folders, currentFolderId],
  );

  const currentChildFolders = useMemo(() => {
    if (activeTab !== "all" || appliedQuery !== "") return [];
    return folders
      .filter((f) => (f.parent_id ?? null) === currentFolderId)
      .sort((a, b) => a.name.localeCompare(b.name, "id"));
  }, [folders, currentFolderId, activeTab, appliedQuery]);

  const refreshFolders = useCallback(async () => {
    try {
      const next = await listMediaFolders(workspace.id);
      setFolders(next);
    } catch {
      // Keep existing folder list on transient refresh failure
    }
  }, [workspace.id]);

  const fetchAssets = useCallback(
    async (opts?: {
      tab?: MediaTabKey;
      folderId?: string | null;
      q?: string;
      sort?: AssetSortOption;
      nextPage?: number;
    }) => {
      const tab = opts?.tab ?? activeTab;
      const folderId =
        opts && "folderId" in opts ? opts.folderId ?? null : currentFolderId;
      const q = opts?.q ?? appliedQuery;
      const sort = opts?.sort ?? sortBy;
      const targetPage = opts?.nextPage ?? page;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setListError(null);

      try {
        const isTrash = tab === "trash";
        const isFavorites = tab === "favorites";
        const kind =
          tab === "image" || tab === "video" || tab === "audio"
            ? tab
            : undefined;

        // Scope to folder when browsing "Semua" without search; search/filtered tabs search globally.
        let folderParam: string | undefined;
        if (tab === "all" && q === "") {
          folderParam = folderId ?? "root";
        } else if (folderId && !isTrash && !isFavorites && q === "") {
          folderParam = folderId;
        }

        const res = await listAssets(
          workspace.id,
          {
            q: q || undefined,
            kind,
            scope: isTrash ? "trash" : "active",
            favorite: isFavorites ? true : undefined,
            folder_id: folderParam,
            sort,
            page: targetPage,
            per_page: PER_PAGE,
          },
          controller.signal,
        );

        if (controller.signal.aborted) return;
        setItems(res.data);
        setMeta(res.meta);
        setSelectedIds(new Set());
      } catch (err) {
        if (controller.signal.aborted) return;
        setListError(
          err instanceof ApiClientError
            ? err.message
            : "Gagal memuat daftar aset media.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [workspace.id, activeTab, currentFolderId, appliedQuery, sortBy, page],
  );

  const handleTabChange = (nextTab: MediaTabKey) => {
    const nextFolder = nextTab === "all" ? currentFolderId : null;
    setActiveTab(nextTab);
    setCurrentFolderId(nextFolder);
    setPage(1);
    void fetchAssets({
      tab: nextTab,
      folderId: nextFolder,
      q: appliedQuery,
      sort: sortBy,
      nextPage: 1,
    });
  };

  const handleFolderNavigate = (nextFolderId: string | null) => {
    setCurrentFolderId(nextFolderId);
    setPage(1);
    void fetchAssets({
      tab: activeTab,
      folderId: nextFolderId,
      q: appliedQuery,
      sort: sortBy,
      nextPage: 1,
    });
  };

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }
    searchDebounceRef.current = setTimeout(() => {
      const trimmed = value.trim();
      setAppliedQuery(trimmed);
      setPage(1);
      void fetchAssets({
        tab: activeTab,
        folderId: currentFolderId,
        q: trimmed,
        sort: sortBy,
        nextPage: 1,
      });
    }, 300);
  };

  const handleClearSearch = () => {
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }
    setSearchInput("");
    setAppliedQuery("");
    setPage(1);
    void fetchAssets({
      tab: activeTab,
      folderId: currentFolderId,
      q: "",
      sort: sortBy,
      nextPage: 1,
    });
  };

  const handleSortChange = (nextSort: AssetSortOption) => {
    setSortBy(nextSort);
    setPage(1);
    void fetchAssets({
      tab: activeTab,
      folderId: currentFolderId,
      q: appliedQuery,
      sort: nextSort,
      nextPage: 1,
    });
  };

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    void fetchAssets({
      tab: activeTab,
      folderId: currentFolderId,
      q: appliedQuery,
      sort: sortBy,
      nextPage,
    });
  };

  const openUploadModal = (droppedFiles: File[] = []) => {
    if (!canEdit) return;
    setUploadModalState((prev) => ({
      open: true,
      sessionKey: prev.sessionKey + 1,
      initialFiles: droppedFiles,
    }));
  };

  // Whole-page desktop file drag-and-drop handlers
  const isExternalFileDrag = (event: DragEvent) => {
    const types = Array.from(event.dataTransfer?.types ?? []);
    return (
      types.includes("Files") &&
      !types.includes("application/x-creatorflow-asset-id")
    );
  };

  const handlePageDragEnter = (event: DragEvent<HTMLDivElement>) => {
    if (!canEdit || activeTab === "trash" || !isExternalFileDrag(event)) return;
    event.preventDefault();
    pageDragDepthRef.current += 1;
    setPageFileDragActive(true);
  };

  const handlePageDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!canEdit || activeTab === "trash" || !isExternalFileDrag(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };

  const handlePageDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!canEdit || activeTab === "trash" || !isExternalFileDrag(event)) return;
    event.preventDefault();
    pageDragDepthRef.current = Math.max(0, pageDragDepthRef.current - 1);
    if (pageDragDepthRef.current === 0) {
      setPageFileDragActive(false);
    }
  };

  const handlePageDrop = (event: DragEvent<HTMLDivElement>) => {
    if (!canEdit || activeTab === "trash" || !isExternalFileDrag(event)) return;
    event.preventDefault();
    pageDragDepthRef.current = 0;
    setPageFileDragActive(false);

    const dropped = Array.from(event.dataTransfer.files ?? []);
    if (dropped.length > 0) {
      openUploadModal(dropped);
    }
  };

  // Internal drag-and-drop of a media card onto a folder
  const handleDropAssetIntoFolder = async (
    event: DragEvent,
    targetFolderId: string | null,
  ) => {
    event.preventDefault();
    setDragHoverFolderId(null);
    const draggedAssetId = event.dataTransfer.getData(
      "application/x-creatorflow-asset-id",
    );
    if (!draggedAssetId || !canEdit) return;

    try {
      await updateAsset(workspace.id, draggedAssetId, {
        folder_id: targetFolderId,
      });
      const folderLabel = targetFolderId
        ? foldersById.get(targetFolderId)?.name ?? "folder tujuan"
        : "Folder utama";
      setFeedback({
        tone: "success",
        message: `Media berhasil dipindahkan ke ${folderLabel}.`,
      });
      await Promise.all([fetchAssets(), refreshFolders()]);
    } catch (err) {
      setFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal memindahkan media ke folder.",
      });
    }
  };

  const handleToggleFavorite = async (asset: AssetItem) => {
    if (!canEdit) return;
    const nextFav = !asset.is_favorite;
    // Optimistic update
    setItems((prev) =>
      prev.map((item) =>
        item.id === asset.id ? { ...item, is_favorite: nextFav } : item,
      ),
    );
    try {
      const updated = await updateAsset(workspace.id, asset.id, {
        is_favorite: nextFav,
      });
      if (activeTab === "favorites" && !nextFav) {
        setItems((prev) => prev.filter((item) => item.id !== asset.id));
      } else {
        setItems((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item)),
        );
      }
    } catch (err) {
      // Rollback on failure
      setItems((prev) =>
        prev.map((item) =>
          item.id === asset.id
            ? { ...item, is_favorite: asset.is_favorite }
            : item,
        ),
      );
      setFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal memperbarui status favorit.",
      });
    }
  };

  const handleRestoreSingle = async (asset: AssetItem) => {
    try {
      await restoreAsset(workspace.id, asset.id);
      setPreviewAsset(null);
      setFeedback({
        tone: "success",
        message: `"${asset.filename}" dipulihkan dari sampah.`,
      });
      await Promise.all([fetchAssets(), refreshFolders()]);
      router.refresh();
    } catch (err) {
      setFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal memulihkan aset dari sampah.",
      });
    }
  };

  const handleBulkRestore = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    try {
      const res = await bulkAssetsAction(workspace.id, {
        action: "restore",
        asset_ids: ids,
      });
      setStorage(res.storage);
      setSelectedIds(new Set());
      setFeedback({
        tone: "success",
        message: `${res.affected} aset dipulihkan dari sampah.`,
      });
      await Promise.all([fetchAssets(), refreshFolders()]);
      router.refresh();
    } catch (err) {
      setFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal memulihkan aset yang dipilih.",
      });
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    setConfirmState((prev) => (prev ? { ...prev, error: null } : null));

    try {
      if (confirmState.mode === "trash" && confirmState.asset) {
        await trashAsset(
          workspace.id,
          confirmState.asset.id,
          confirmState.needsForce,
        );
        setFeedback({
          tone: "info",
          message: `"${confirmState.asset.filename}" dipindahkan ke sampah.`,
        });
        if (previewAsset?.id === confirmState.asset.id) {
          setPreviewAsset(null);
        }
      } else if (
        confirmState.mode === "permanent_delete" &&
        confirmState.asset
      ) {
        const res = await deleteAsset(
          workspace.id,
          confirmState.asset.id,
          confirmState.needsForce,
        );
        setStorage(res.storage);
        setFeedback({
          tone: "info",
          message: `"${confirmState.asset.filename}" dihapus permanen dan kuota diperbarui.`,
        });
        if (previewAsset?.id === confirmState.asset.id) {
          setPreviewAsset(null);
        }
      } else if (
        confirmState.mode === "bulk_trash" &&
        confirmState.assetIds?.length
      ) {
        const res = await bulkAssetsAction(workspace.id, {
          action: "trash",
          asset_ids: confirmState.assetIds,
          force: confirmState.needsForce,
        });
        setStorage(res.storage);
        setFeedback({
          tone: "info",
          message: `${res.affected} media dipindahkan ke sampah.`,
        });
      } else if (
        confirmState.mode === "bulk_delete" &&
        confirmState.assetIds?.length
      ) {
        const res = await bulkAssetsAction(workspace.id, {
          action: "delete",
          asset_ids: confirmState.assetIds,
          force: confirmState.needsForce,
        });
        setStorage(res.storage);
        setFeedback({
          tone: "info",
          message: `${res.affected} media dihapus permanen dan kuota diperbarui.`,
        });
      }

      setConfirmState(null);
      setSelectedIds(new Set());
      await Promise.all([fetchAssets(), refreshFolders()]);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "ASSET_ATTACHED") {
        setConfirmState((prev) =>
          prev ? { ...prev, needsForce: true, error: err.message } : null,
        );
      } else {
        setConfirmState((prev) =>
          prev
            ? {
                ...prev,
                error:
                  err instanceof ApiClientError
                    ? err.message
                    : "Aksi gagal diproses. Coba lagi.",
              }
            : null,
        );
      }
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleToggleSelect = (assetId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(assetId)) {
        next.delete(assetId);
      } else {
        next.add(assetId);
      }
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    setSelectedIds((prev) => {
      const allSelected =
        items.length > 0 && items.every((item) => prev.has(item.id));
      if (allSelected) return new Set();
      return new Set(items.map((item) => item.id));
    });
  };

  const quotaPct =
    storage.quota_bytes > 0
      ? Math.min(100, (storage.used_bytes / storage.quota_bytes) * 100)
      : 0;
  const totalPages = Math.max(1, Math.ceil(meta.total / (meta.per_page || PER_PAGE)));
  const isTrashScope = activeTab === "trash";
  const showFolderBadge = activeTab !== "all" || appliedQuery !== "";
  const isLibraryCompletelyEmpty =
    activeTab === "all" &&
    currentFolderId === null &&
    appliedQuery === "" &&
    folders.length === 0 &&
    items.length === 0;
  const isEmptySubfolder =
    activeTab === "all" &&
    currentFolderId !== null &&
    appliedQuery === "" &&
    currentChildFolders.length === 0 &&
    items.length === 0;
  const currentFolderName = currentFolderId
    ? foldersById.get(currentFolderId)?.name ?? "Folder"
    : "Pustaka Media";

  return (
    <div
      onDragEnter={handlePageDragEnter}
      onDragOver={handlePageDragOver}
      onDragLeave={handlePageDragLeave}
      onDrop={handlePageDrop}
      className="relative space-y-5"
    >
      {/* Full-workspace desktop drop overlay */}
      {pageFileDragActive ? (
        <div className="pointer-events-none fixed inset-4 z-40 flex items-center justify-center rounded-[12px] border-2 border-dashed border-app-accent bg-surface/90 backdrop-blur-[2px]">
          <div className="flex flex-col items-center gap-2 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-app-accent/10 text-app-accent">
              <UploadIcon className="h-5 w-5" />
            </div>
            <p className="text-base font-semibold text-ink">
              Lepaskan file untuk mengunggah ke {currentFolderName}
            </p>
            <p className="text-xs text-muted">
              Gambar, video, atau audio akan masuk ke antrean unggah
            </p>
          </div>
        </div>
      ) : null}

      {/* 1. Compact Page Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[28px] font-semibold tracking-tight text-ink leading-tight sm:text-[30px]">
            Pustaka Media
          </h1>
          <p className="mt-0.5 text-[14px] text-muted">
            Kelola gambar, video, dan audio privat untuk produksi kontenmu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Compact storage indicator */}
          <div
            title={`Penyimpanan terpakai ${formatBytes(storage.used_bytes)} dari ${formatBytes(storage.quota_bytes)}`}
            className="inline-flex min-h-9 items-center gap-2 rounded-[8px] border border-border bg-surface px-2.5 text-xs text-muted"
          >
            <HardDriveIcon className="h-3.5 w-3.5 shrink-0 text-muted" />
            <span className="font-medium text-ink tabular-nums">
              {formatBytes(storage.used_bytes)}
            </span>
            <span className="tabular-nums">/ {formatBytes(storage.quota_bytes)}</span>
            {storage.used_bytes > 0 ? (
              <span className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-canvas ring-1 ring-border sm:inline-block">
                <span
                  className={`block h-full ${
                    quotaPct >= 95
                      ? "bg-danger"
                      : quotaPct >= 80
                        ? "bg-warning"
                        : "bg-app-accent"
                  }`}
                  style={{ width: `${Math.max(4, quotaPct)}%` }}
                />
              </span>
            ) : null}
          </div>

          {canEdit ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setFolderFormState((prev) => ({
                    open: true,
                    sessionKey: prev.sessionKey + 1,
                    mode: "create",
                    folder: null,
                  }))
                }
              >
                <FolderPlusIcon className="h-4 w-4" />
                Folder baru
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => openUploadModal([])}
              >
                <UploadIcon className="h-4 w-4" />
                Unggah media
              </Button>
            </>
          ) : null}
        </div>
      </header>

      {!canEdit ? (
        <AlertBanner
          tone="info"
          message="Anda masuk sebagai Viewer di workspace ini. Anda dapat melihat pratinjau dan mengunduh media."
        />
      ) : null}

      {feedback ? (
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <AlertBanner tone={feedback.tone} message={feedback.message} />
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Tutup notifikasi"
            className="mt-2 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] text-muted hover:bg-canvas hover:text-ink cursor-pointer"
          >
            <XIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* 2. Borderless Media Toolbar */}
      <div className="flex flex-col gap-3 border-b border-border/80 pb-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Kategori media"
          className="flex items-center gap-1 overflow-x-auto pb-0.5 lg:pb-0"
        >
          {MEDIA_TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleTabChange(tab.key)}
                className={`inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-[8px] px-2.5 text-[13px] font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-app-accent/10 text-app-accent"
                    : "text-muted hover:bg-surface hover:text-ink"
                }`}
              >
                {tab.key === "favorites" ? (
                  <StarIcon
                    filled={active}
                    className="h-3.5 w-3.5"
                  />
                ) : tab.key === "trash" ? (
                  <Trash2Icon className="h-3.5 w-3.5" />
                ) : null}
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Search, Sort, View Switch */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[190px] flex-1 sm:w-56 sm:flex-initial">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-muted" />
            <label htmlFor="media-live-search" className="sr-only">
              Cari nama file media
            </label>
            <input
              id="media-live-search"
              type="text"
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Cari nama file..."
              className="block min-h-9 w-full rounded-[8px] border border-border bg-surface py-1.5 pr-8 pl-8 text-sm text-ink placeholder:text-muted/70 focus:border-app-accent focus:outline-none"
            />
            {searchInput ? (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={handleClearSearch}
                className="absolute top-1/2 right-2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <label htmlFor="media-sort-select" className="sr-only">
            Urutkan media
          </label>
          <select
            id="media-sort-select"
            value={sortBy}
            onChange={(e) => handleSortChange(e.target.value as AssetSortOption)}
            className="min-h-9 rounded-[8px] border border-border bg-surface px-2.5 text-[13px] font-medium text-ink focus:border-app-accent focus:outline-none cursor-pointer"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <div
            role="group"
            aria-label="Mode tampilan"
            className="inline-flex rounded-[8px] border border-border bg-surface p-0.5"
          >
            <button
              type="button"
              aria-pressed={viewMode === "grid"}
              aria-label="Tampilan grid"
              onClick={() => setViewMode("grid")}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-[6px] transition-colors cursor-pointer ${
                viewMode === "grid"
                  ? "bg-app-accent/10 text-app-accent"
                  : "text-muted hover:text-ink"
              }`}
            >
              <LayoutGridIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "list"}
              aria-label="Tampilan daftar"
              onClick={() => setViewMode("list")}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-[6px] transition-colors cursor-pointer ${
                viewMode === "list"
                  ? "bg-app-accent/10 text-app-accent"
                  : "text-muted hover:text-ink"
              }`}
            >
              <ListIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Folder breadcrumbs when inside a folder */}
      {activeTab === "all" && currentFolderId !== null ? (
        <nav
          aria-label="Navigasi folder"
          className="flex flex-wrap items-center gap-1 text-sm"
        >
          <button
            type="button"
            onClick={() => handleFolderNavigate(null)}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes("application/x-creatorflow-asset-id")) {
                e.preventDefault();
                setDragHoverFolderId("root");
              }
            }}
            onDragLeave={() => setDragHoverFolderId(null)}
            onDrop={(e) => void handleDropAssetIntoFolder(e, null)}
            className={`rounded-[6px] px-2 py-1 text-[13px] font-medium transition-colors cursor-pointer ${
              dragHoverFolderId === "root"
                ? "bg-app-accent/15 text-app-accent ring-1 ring-app-accent"
                : "text-muted hover:bg-surface hover:text-ink"
            }`}
          >
            Semua media
          </button>

          {breadcrumbs.map((crumb, index) => {
            const isLast = index === breadcrumbs.length - 1;
            return (
              <div key={crumb.id} className="inline-flex items-center gap-1">
                <ChevronRightIcon className="h-3.5 w-3.5 text-muted/70" />
                {isLast ? (
                  <span className="px-1.5 py-1 text-[13px] font-semibold text-ink">
                    {crumb.name}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleFolderNavigate(crumb.id)}
                    onDragOver={(e) => {
                      if (
                        e.dataTransfer.types.includes(
                          "application/x-creatorflow-asset-id",
                        )
                      ) {
                        e.preventDefault();
                        setDragHoverFolderId(crumb.id);
                      }
                    }}
                    onDragLeave={() => setDragHoverFolderId(null)}
                    onDrop={(e) => void handleDropAssetIntoFolder(e, crumb.id)}
                    className={`rounded-[6px] px-2 py-1 text-[13px] font-medium transition-colors cursor-pointer ${
                      dragHoverFolderId === crumb.id
                        ? "bg-app-accent/15 text-app-accent ring-1 ring-app-accent"
                        : "text-muted hover:bg-surface hover:text-ink"
                    }`}
                  >
                    {crumb.name}
                  </button>
                )}
              </div>
            );
          })}
        </nav>
      ) : null}

      {/* Trash storage note */}
      {isTrashScope && items.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-border bg-surface px-3.5 py-2.5 text-xs text-muted">
          <span>
            Media di sampah masih menggunakan kuota penyimpanan sampai dihapus permanen.
          </span>
          {canEdit ? (
            <button
              type="button"
              onClick={handleToggleSelectAll}
              className="font-medium text-app-accent hover:underline cursor-pointer"
            >
              {selectedIds.size === items.length
                ? "Batal pilih semua"
                : "Pilih semua di halaman ini"}
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Sticky Bulk Action Bar when >=1 media selected */}
      {canEdit && selectedIds.size > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-app-accent/30 bg-app-accent/[0.06] px-3.5 py-2">
          <div className="flex items-center gap-2.5 text-xs font-medium text-ink">
            <span className="tabular-nums">{selectedIds.size} media dipilih</span>
            <button
              type="button"
              onClick={handleToggleSelectAll}
              className="text-app-accent hover:underline cursor-pointer"
            >
              {items.every((i) => selectedIds.has(i.id))
                ? "Lepas semua"
                : "Pilih semua di halaman"}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!isTrashScope ? (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setMoveModalState((prev) => ({
                      open: true,
                      sessionKey: prev.sessionKey + 1,
                      assetIds: Array.from(selectedIds),
                      initialFolderId: currentFolderId,
                    }))
                  }
                >
                  <FolderInputIcon className="h-3.5 w-3.5" />
                  Pindahkan
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() =>
                    setConfirmState({
                      mode: "bulk_trash",
                      assetIds: Array.from(selectedIds),
                      needsForce: false,
                      error: null,
                    })
                  }
                >
                  <Trash2Icon className="h-3.5 w-3.5" />
                  Pindah ke sampah
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleBulkRestore()}
                >
                  <RotateCcwIcon className="h-3.5 w-3.5" />
                  Pulihkan
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() =>
                    setConfirmState({
                      mode: "bulk_delete",
                      assetIds: Array.from(selectedIds),
                      needsForce: false,
                      error: null,
                    })
                  }
                >
                  <Trash2Icon className="h-3.5 w-3.5" />
                  Hapus permanen
                </Button>
              </>
            )}

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelectedIds(new Set())}
            >
              Batal
            </Button>
          </div>
        </div>
      ) : null}

      {/* Folders row (visible in Semua tab when not searching) */}
      {currentChildFolders.length > 0 ? (
        <section aria-label="Folder media" className="space-y-2">
          <p className="text-xs font-medium text-muted">Folder</p>
          <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {currentChildFolders.map((folder) => {
              const isDropTarget = dragHoverFolderId === folder.id;
              return (
                <li
                  key={folder.id}
                  onDragOver={(e) => {
                    if (
                      e.dataTransfer.types.includes(
                        "application/x-creatorflow-asset-id",
                      )
                    ) {
                      e.preventDefault();
                      setDragHoverFolderId(folder.id);
                    }
                  }}
                  onDragLeave={() => setDragHoverFolderId(null)}
                  onDrop={(e) => void handleDropAssetIntoFolder(e, folder.id)}
                  className={`group relative flex items-center justify-between gap-2 rounded-[10px] border bg-surface px-3 py-2.5 transition-colors ${
                    isDropTarget
                      ? "border-app-accent bg-app-accent/5 ring-1 ring-app-accent/30"
                      : "border-border hover:border-ink/25"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleFolderNavigate(folder.id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                  >
                    <FolderIcon className="h-[18px] w-[18px] shrink-0 text-app-accent" />
                    <div className="min-w-0">
                      <p
                        className="truncate text-[13px] font-medium text-ink"
                        title={folder.name}
                      >
                        {folder.name}
                      </p>
                      <p className="text-[11px] text-muted tabular-nums">
                        {folder.asset_count} file
                        {folder.child_folder_count > 0
                          ? ` · ${folder.child_folder_count} folder`
                          : ""}
                      </p>
                    </div>
                  </button>

                  {canEdit ? (
                    <div
                      className="relative shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        aria-label={`Menu folder ${folder.name}`}
                        onClick={() =>
                          setOpenFolderMenuId((prev) =>
                            prev === folder.id ? null : folder.id,
                          )
                        }
                        className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] text-muted hover:bg-canvas hover:text-ink cursor-pointer"
                      >
                        <MoreHorizontalIcon className="h-4 w-4" />
                      </button>

                      {openFolderMenuId === folder.id ? (
                        <div
                          role="menu"
                          className="absolute right-0 top-8 z-30 w-40 rounded-[10px] border border-border bg-surface p-1 shadow-[0_10px_28px_rgba(20,23,25,0.14)]"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenFolderMenuId(null);
                              setFolderFormState((prev) => ({
                                open: true,
                                sessionKey: prev.sessionKey + 1,
                                mode: "rename",
                                folder,
                              }));
                            }}
                            className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-xs font-medium text-ink hover:bg-canvas cursor-pointer"
                          >
                            <PenLineIcon className="h-3.5 w-3.5 text-muted" />
                            Ubah nama
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenFolderMenuId(null);
                              setDeletingFolder(folder);
                            }}
                            className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-xs font-medium text-danger hover:bg-danger/5 cursor-pointer"
                          >
                            <Trash2Icon className="h-3.5 w-3.5" />
                            Hapus folder
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* Main Media Content Area */}
      {listError ? (
        <ErrorState
          title="Gagal memuat pustaka media"
          message={listError}
          onRetry={() => void fetchAssets()}
        />
      ) : loading ? (
        <MediaLoadingSkeleton viewMode={viewMode} />
      ) : items.length === 0 ? (
        isLibraryCompletelyEmpty ? (
          /* Primary functional empty state with direct drag-and-drop */
          <div className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-border bg-surface px-6 py-14 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-[10px] border border-border bg-canvas text-ink">
              <UploadIcon className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-ink">
              Belum ada media
            </h2>
            <p className="mt-1 max-w-md text-sm text-muted">
              Unggah gambar, video, atau audio untuk digunakan dalam produksi kontenmu.
            </p>
            {canEdit ? (
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => openUploadModal([])}
                >
                  <UploadIcon className="h-4 w-4" />
                  Unggah media
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() =>
                    setFolderFormState((prev) => ({
                      open: true,
                      sessionKey: prev.sessionKey + 1,
                      mode: "create",
                      folder: null,
                    }))
                  }
                >
                  <FolderPlusIcon className="h-4 w-4" />
                  Buat folder
                </Button>
              </div>
            ) : null}
            {canEdit ? (
              <p className="mt-3 text-xs text-muted">
                Atau seret langsung file dari komputer ke area ini.
              </p>
            ) : null}
          </div>
        ) : isEmptySubfolder ? (
          <div className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-border bg-surface px-6 py-12 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-border bg-canvas text-muted">
              <FolderIcon className="h-5 w-5" />
            </div>
            <h2 className="mt-3 text-sm font-semibold text-ink">
              Folder &ldquo;{currentFolderName}&rdquo; masih kosong
            </h2>
            <p className="mt-1 max-w-sm text-xs text-muted">
              Seret file ke sini atau unggah media langsung ke folder ini.
            </p>
            {canEdit ? (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => openUploadModal([])}
                >
                  <UploadIcon className="h-4 w-4" />
                  Unggah ke folder ini
                </Button>
              </div>
            ) : null}
          </div>
        ) : activeTab === "trash" ? (
          <div className="flex flex-col items-center justify-center rounded-[10px] border border-border bg-surface px-6 py-11 text-center">
            <Trash2Icon className="h-5 w-5 text-muted" />
            <h2 className="mt-2.5 text-sm font-semibold text-ink">
              Sampah kosong
            </h2>
            <p className="mt-1 text-xs text-muted">
              Media yang dipindahkan ke sampah akan tampil di sini sebelum dihapus permanen.
            </p>
          </div>
        ) : activeTab === "favorites" ? (
          <div className="flex flex-col items-center justify-center rounded-[10px] border border-border bg-surface px-6 py-11 text-center">
            <StarIcon className="h-5 w-5 text-muted" />
            <h2 className="mt-2.5 text-sm font-semibold text-ink">
              Belum ada media favorit
            </h2>
            <p className="mt-1 text-xs text-muted">
              Tandai gambar, video, atau audio penting dengan ikon bintang agar cepat ditemukan.
            </p>
          </div>
        ) : currentChildFolders.length > 0 && appliedQuery === "" ? (
          <p className="py-4 text-center text-xs text-muted">
            Belum ada file langsung di lokasi ini. Buka folder di atas atau unggah file baru.
          </p>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-[10px] border border-border bg-surface px-6 py-11 text-center">
            <SearchIcon className="h-5 w-5 text-muted" />
            <h2 className="mt-2.5 text-sm font-semibold text-ink">
              Tidak ada media yang cocok
            </h2>
            <p className="mt-1 text-xs text-muted">
              Coba kata kunci lain atau ubah filter tipe media.
            </p>
            <div className="mt-4">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  if (searchDebounceRef.current) {
                    clearTimeout(searchDebounceRef.current);
                  }
                  setSearchInput("");
                  setAppliedQuery("");
                  setActiveTab("all");
                  setCurrentFolderId(null);
                  setPage(1);
                  void fetchAssets({
                    tab: "all",
                    folderId: null,
                    q: "",
                    sort: sortBy,
                    nextPage: 1,
                  });
                }}
              >
                Reset filter
              </Button>
            </div>
          </div>
        )
      ) : (
        <section aria-label="Daftar file media" className="space-y-2.5">
          {currentChildFolders.length > 0 ? (
            <p className="text-xs font-medium text-muted">
              File ({meta.total})
            </p>
          ) : null}

          {viewMode === "grid" ? (
            <MediaGrid
              workspaceId={workspace.id}
              timezone={workspace.timezone}
              items={items}
              foldersById={foldersById}
              showFolderBadge={showFolderBadge}
              isTrashScope={isTrashScope}
              canEdit={canEdit}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
              onToggleSelectAll={handleToggleSelectAll}
              onPreview={setPreviewAsset}
              onRename={setRenamingAsset}
              onMove={(asset) =>
                setMoveModalState((prev) => ({
                  open: true,
                  sessionKey: prev.sessionKey + 1,
                  assetIds: [asset.id],
                  initialFolderId: asset.folder_id ?? null,
                }))
              }
              onToggleFavorite={(asset) => void handleToggleFavorite(asset)}
              onTrash={(asset) =>
                setConfirmState({
                  mode: "trash",
                  asset,
                  needsForce: asset.attached_count > 0,
                  error: null,
                })
              }
              onRestore={(asset) => void handleRestoreSingle(asset)}
              onPermanentDelete={(asset) =>
                setConfirmState({
                  mode: "permanent_delete",
                  asset,
                  needsForce: asset.attached_count > 0,
                  error: null,
                })
              }
            />
          ) : (
            <MediaTable
              workspaceId={workspace.id}
              timezone={workspace.timezone}
              items={items}
              foldersById={foldersById}
              showFolderBadge={showFolderBadge}
              isTrashScope={isTrashScope}
              canEdit={canEdit}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
              onToggleSelectAll={handleToggleSelectAll}
              onPreview={setPreviewAsset}
              onRename={setRenamingAsset}
              onMove={(asset) =>
                setMoveModalState((prev) => ({
                  open: true,
                  sessionKey: prev.sessionKey + 1,
                  assetIds: [asset.id],
                  initialFolderId: asset.folder_id ?? null,
                }))
              }
              onToggleFavorite={(asset) => void handleToggleFavorite(asset)}
              onTrash={(asset) =>
                setConfirmState({
                  mode: "trash",
                  asset,
                  needsForce: asset.attached_count > 0,
                  error: null,
                })
              }
              onRestore={(asset) => void handleRestoreSingle(asset)}
              onPermanentDelete={(asset) =>
                setConfirmState({
                  mode: "permanent_delete",
                  asset,
                  needsForce: asset.attached_count > 0,
                  error: null,
                })
              }
            />
          )}
        </section>
      )}

      {/* Pagination */}
      {totalPages > 1 ? (
        <div className="flex items-center justify-between border-t border-border/70 pt-3">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1 || loading}
            onClick={() => handlePageChange(Math.max(1, page - 1))}
          >
            Sebelumnya
          </Button>
          <span className="text-xs text-muted tabular-nums">
            Halaman {page} dari {totalPages} · {meta.total} media
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= totalPages || loading}
            onClick={() => handlePageChange(Math.min(totalPages, page + 1))}
          >
            Berikutnya
          </Button>
        </div>
      ) : null}

      {/* Upload Media Modal */}
      {uploadModalState.open ? (
        <UploadMediaModal
          key={uploadModalState.sessionKey}
          open={uploadModalState.open}
          onClose={() =>
            setUploadModalState((prev) => ({ ...prev, open: false }))
          }
          workspaceId={workspace.id}
          storage={storage}
          folders={folders}
          initialFolderId={currentFolderId}
          initialFiles={uploadModalState.initialFiles}
          onBatchComplete={(nextStorage, uploadedCount) => {
            setStorage(nextStorage);
            setPage(1);
            setFeedback({
              tone: "success",
              message:
                uploadedCount === 1
                  ? "1 file media berhasil diunggah."
                  : `${uploadedCount} file media berhasil diunggah.`,
            });
            void Promise.all([fetchAssets({ nextPage: 1 }), refreshFolders()]);
            router.refresh();
          }}
        />
      ) : null}

      {/* Create / Rename Folder Modal */}
      {folderFormState.open ? (
        <FolderFormModal
          key={folderFormState.sessionKey}
          open={folderFormState.open}
          onClose={() =>
            setFolderFormState((prev) => ({ ...prev, open: false }))
          }
          workspaceId={workspace.id}
          mode={folderFormState.mode}
          folder={folderFormState.folder}
          parentFolderId={currentFolderId}
          folders={folders}
          onSaved={(saved) => {
            setFeedback({
              tone: "success",
              message:
                folderFormState.mode === "create"
                  ? `Folder "${saved.name}" berhasil dibuat.`
                  : `Folder diperbarui menjadi "${saved.name}".`,
            });
            void refreshFolders();
          }}
        />
      ) : null}

      {/* Delete Folder Confirmation Modal */}
      <DeleteFolderModal
        open={deletingFolder !== null}
        onClose={() => setDeletingFolder(null)}
        workspaceId={workspace.id}
        folder={deletingFolder}
        onDeleted={(deletedId) => {
          const fallbackParent = deletingFolder?.parent_id ?? null;
          setFeedback({
            tone: "info",
            message: `Folder "${deletingFolder?.name ?? ""}" dihapus. Media di dalamnya tetap aman.`,
          });
          const nextFolder =
            currentFolderId === deletedId ? fallbackParent : currentFolderId;
          if (currentFolderId === deletedId) {
            setCurrentFolderId(fallbackParent);
            setPage(1);
          }
          void Promise.all([
            fetchAssets({ folderId: nextFolder, nextPage: 1 }),
            refreshFolders(),
          ]);
        }}
      />

      {/* Rename Asset Modal */}
      {renamingAsset ? (
        <RenameAssetModal
          key={renamingAsset.id}
          open={renamingAsset !== null}
          onClose={() => setRenamingAsset(null)}
          workspaceId={workspace.id}
          asset={renamingAsset}
          onRenamed={(updated) => {
            setItems((prev) =>
              prev.map((item) => (item.id === updated.id ? updated : item)),
            );
            setFeedback({
              tone: "success",
              message: `Nama file diubah menjadi "${updated.filename}".`,
            });
          }}
        />
      ) : null}

      {/* Move Single or Bulk Assets Modal */}
      {moveModalState.open ? (
        <MoveAssetsModal
          key={moveModalState.sessionKey}
          open={moveModalState.open}
          onClose={() =>
            setMoveModalState((prev) => ({ ...prev, open: false }))
          }
          folders={folders}
          count={moveModalState.assetIds.length}
          initialFolderId={moveModalState.initialFolderId}
          onConfirmMove={async (targetFolderId) => {
            if (moveModalState.assetIds.length === 1) {
              await updateAsset(workspace.id, moveModalState.assetIds[0]!, {
                folder_id: targetFolderId,
              });
            } else {
              await bulkAssetsAction(workspace.id, {
                action: "move",
                asset_ids: moveModalState.assetIds,
                folder_id: targetFolderId,
              });
            }
            const label = targetFolderId
              ? foldersById.get(targetFolderId)?.name ?? "folder tujuan"
              : "Folder utama";
            setSelectedIds(new Set());
            setFeedback({
              tone: "success",
              message:
                moveModalState.assetIds.length === 1
                  ? `Media dipindahkan ke ${label}.`
                  : `${moveModalState.assetIds.length} media dipindahkan ke ${label}.`,
            });
            await Promise.all([fetchAssets(), refreshFolders()]);
          }}
        />
      ) : null}

      {/* Large Centered Media Preview & Production Integration Modal */}
      {previewAsset ? (
        <MediaPreviewModal
          key={previewAsset.id}
          workspace={workspace}
          asset={previewAsset}
          canEdit={canEdit}
          onClose={() => setPreviewAsset(null)}
          onAssetUpdated={(updated) => {
            setPreviewAsset(updated);
            setItems((prev) =>
              prev.map((item) => (item.id === updated.id ? updated : item)),
            );
          }}
          onRequestMove={(asset) =>
            setMoveModalState((prev) => ({
              open: true,
              sessionKey: prev.sessionKey + 1,
              assetIds: [asset.id],
              initialFolderId: asset.folder_id ?? null,
            }))
          }
          onRequestTrash={(asset) =>
            setConfirmState({
              mode: "trash",
              asset,
              needsForce: asset.attached_count > 0,
              error: null,
            })
          }
          onRequestRestore={(asset) => void handleRestoreSingle(asset)}
          onRequestPermanentDelete={(asset) =>
            setConfirmState({
              mode: "permanent_delete",
              asset,
              needsForce: asset.attached_count > 0,
              error: null,
            })
          }
        />
      ) : null}

      {/* Trash & Permanent Delete Confirmation Modal */}
      <ModalDialog
        open={confirmState !== null}
        onClose={() => {
          if (!confirmBusy) setConfirmState(null);
        }}
        title={
          confirmState?.mode === "trash"
            ? "Pindahkan media ke sampah?"
            : confirmState?.mode === "bulk_trash"
              ? `Pindahkan ${confirmState.assetIds?.length ?? 0} media ke sampah?`
              : confirmState?.mode === "bulk_delete"
                ? `Hapus permanen ${confirmState.assetIds?.length ?? 0} media?`
                : "Hapus media secara permanen?"
        }
        description={
          confirmState?.mode === "trash" && confirmState.asset
            ? `"${confirmState.asset.filename}" akan dipindahkan ke tab Sampah dan masih dapat dipulihkan.`
            : confirmState?.mode === "permanent_delete" && confirmState.asset
              ? `"${confirmState.asset.filename}" (${formatBytes(confirmState.asset.bytes)}) akan dihapus permanen dan tidak dapat dipulihkan.`
              : confirmState?.mode === "bulk_trash"
                ? "Media yang dipilih akan dipindahkan ke tab Sampah dan masih bisa dipulihkan."
                : "Semua media yang dipilih akan dihapus permanen dari penyimpanan privat dan kuota akan dibebaskan."
        }
        maxWidthClass="max-w-md"
      >
        {confirmState ? (
          <div className="space-y-4">
            {confirmState.needsForce ? (
              <AlertBanner
                tone="warning"
                message={
                  confirmState.mode === "trash" ||
                  confirmState.mode === "bulk_trash"
                    ? "Media ini masih digunakan pada konten produksi atau storyboard. Anda tetap dapat memindahkannya ke sampah dan memulihkannya kapan saja."
                    : "Media ini masih terpasang pada konten produksi atau storyboard. Menghapus permanen akan melepaskan semua lampirannya sekaligus menghapus file."
                }
              />
            ) : null}

            {confirmState.error ? (
              <AlertBanner tone="danger" message={confirmState.error} />
            ) : null}

            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={confirmBusy}
                onClick={() => setConfirmState(null)}
              >
                Batal
              </Button>
              <Button
                variant="danger"
                size="sm"
                disabled={confirmBusy}
                onClick={() => void handleConfirmAction()}
              >
                {confirmBusy
                  ? "Memproses..."
                  : confirmState.mode === "trash" ||
                      confirmState.mode === "bulk_trash"
                    ? confirmState.needsForce
                      ? "Tetap pindahkan ke sampah"
                      : "Pindah ke sampah"
                    : confirmState.needsForce
                      ? "Lepaskan & hapus permanen"
                      : "Hapus permanen"}
              </Button>
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </div>
  );
}
