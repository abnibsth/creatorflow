"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ModalDialog } from "@/components/ui/dialog";
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
} from "@/components/ui/state-panel";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  deleteAsset,
  getAssetFileUrl,
  listAssets,
  uploadAssetWithProgress,
} from "@/lib/api/client";
import {
  ApiClientError,
  type ApiMeta,
  type AssetItem,
  type AssetKind,
  type StorageUsage,
  type WorkspaceSummary,
} from "@/lib/api/types";
import { formatDateTimeInTimezone } from "@/lib/production-meta";
import { formatBytes } from "@/lib/timezones";

const KIND_TABS: ReadonlyArray<{ value: AssetKind | "all"; label: string }> = [
  { value: "all", label: "Semua" },
  { value: "image", label: "Gambar" },
  { value: "audio", label: "Audio" },
  { value: "video", label: "Video" },
];

const KIND_LABELS: Record<string, string> = {
  image: "Gambar",
  audio: "Audio",
  video: "Video",
};

const ACCEPT_ATTR =
  "image/jpeg,image/png,image/webp,image/gif,audio/mpeg,audio/wav,audio/mp4,audio/aac,audio/ogg,audio/webm,audio/flac,video/mp4,video/webm,video/quicktime";

interface MediaWorkspaceProps {
  workspace: WorkspaceSummary;
  initialItems: AssetItem[];
  initialMeta: ApiMeta;
  initialStorage: StorageUsage;
}

export function MediaWorkspace({
  workspace,
  initialItems,
  initialMeta,
  initialStorage,
}: MediaWorkspaceProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canEdit = workspace.role === "owner" || workspace.role === "editor";

  const [items, setItems] = useState<AssetItem[]>(initialItems);
  const [meta, setMeta] = useState<ApiMeta>(initialMeta);
  const [storage, setStorage] = useState<StorageUsage>(initialStorage);

  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [kindFilter, setKindFilter] = useState<AssetKind | "all">("all");
  const [searchInput, setSearchInput] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [page, setPage] = useState(initialMeta.page || 1);

  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "danger" | "warning" | "info";
    message: string;
  } | null>(null);

  // Upload state with progress & retry
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Preview & delete confirmation dialogs
  const [previewAsset, setPreviewAsset] = useState<AssetItem | null>(null);
  const [deletingAsset, setDeletingAsset] = useState<AssetItem | null>(null);
  const [deleteNeedsForce, setDeleteNeedsForce] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const maxFileBytes = storage.max_file_bytes ?? 100 * 1024 * 1024;
  const quotaPct =
    storage.quota_bytes > 0
      ? Math.min(100, (storage.used_bytes / storage.quota_bytes) * 100)
      : 0;

  const fetchAssets = async (next: {
    kind: AssetKind | "all";
    q: string;
    page: number;
  }) => {
    setLoading(true);
    setListError(null);

    try {
      const response = await listAssets(workspace.id, {
        kind: next.kind === "all" ? undefined : next.kind,
        q: next.q || undefined,
        page: next.page,
        per_page: 25,
      });
      setItems(response.data);
      setMeta(response.meta);
      setKindFilter(next.kind);
      setAppliedQuery(next.q);
      setPage(response.meta.page);
    } catch (err) {
      setListError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal memuat daftar aset media.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleFilePick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setUploadError(null);
    setUploadProgress(0);
    setSelectedFile(file);
  };

  const handleUpload = async () => {
    if (!canEdit || !selectedFile) {
      return;
    }

    setUploadError(null);
    setFeedback(null);

    if (selectedFile.size === 0) {
      setUploadError("File yang dipilih kosong (0 byte).");
      return;
    }
    if (selectedFile.size > maxFileBytes) {
      setUploadError(
        `Ukuran file (${formatBytes(selectedFile.size)}) melebihi batas maksimal ${formatBytes(maxFileBytes)} per file.`,
      );
      return;
    }
    if (storage.used_bytes + selectedFile.size > storage.quota_bytes) {
      setUploadError(
        "Kuota penyimpanan workspace tidak mencukupi. Hapus aset lama terlebih dahulu.",
      );
      return;
    }

    setUploading(true);
    setUploadProgress(0);

    try {
      const result = await uploadAssetWithProgress(workspace.id, selectedFile, {
        onProgress: (pct) => setUploadProgress(pct),
      });
      setStorage(result.storage);
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      setFeedback({
        tone: "success",
        message: `Aset "${result.asset.filename}" berhasil diunggah ke penyimpanan privat.`,
      });
      await fetchAssets({ kind: kindFilter, q: appliedQuery, page: 1 });
      router.refresh();
    } catch (err) {
      setUploadError(
        err instanceof ApiClientError
          ? err.message
          : "Unggahan gagal. Anda dapat mencoba ulang tanpa memilih ulang file.",
      );
    } finally {
      setUploading(false);
    }
  };

  const openDeleteModal = (asset: AssetItem) => {
    setDeletingAsset(asset);
    setDeleteNeedsForce(asset.attached_count > 0);
    setDeleteError(null);
  };

  const handleConfirmDelete = async () => {
    if (!deletingAsset) return;
    setDeleteError(null);
    setDeleting(true);

    try {
      const result = await deleteAsset(
        workspace.id,
        deletingAsset.id,
        deleteNeedsForce,
      );
      setStorage(result.storage);
      setDeletingAsset(null);
      setFeedback({
        tone: "info",
        message: `Aset "${deletingAsset.filename}" dihapus dan kuota penyimpanan diperbarui.`,
      });
      await fetchAssets({ kind: kindFilter, q: appliedQuery, page });
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "ASSET_ATTACHED") {
        setDeleteNeedsForce(true);
        setDeleteError(err.message);
      } else {
        setDeleteError(
          err instanceof ApiClientError
            ? err.message
            : "Gagal menghapus aset media.",
        );
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void fetchAssets({ kind: kindFilter, q: searchInput.trim(), page: 1 });
  };

  const totalPages = Math.max(1, Math.ceil(meta.total / (meta.per_page || 25)));
  const hasFilter = kindFilter !== "all" || appliedQuery !== "";

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-3 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-ink">
                Penyimpanan Privat Workspace
              </p>
              <p className="text-xs text-muted">
                Semua media disimpan di penyimpanan privat terotorisasi (gambar, audio, video). File aktif seperti HTML/SVG/eksekutabel diblokir.
              </p>
            </div>
            <p className="text-xs font-medium text-ink tabular-nums">
              {formatBytes(storage.used_bytes)} / {formatBytes(storage.quota_bytes)} ({Math.round(quotaPct)}%)
            </p>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-canvas ring-1 ring-border">
            <div
              className={`h-full transition-all ${
                quotaPct >= 95
                  ? "bg-danger"
                  : quotaPct >= 80
                    ? "bg-warning"
                    : "bg-app-accent"
              }`}
              style={{ width: `${quotaPct}%` }}
            />
          </div>

          <p className="text-xs text-muted tabular-nums">
            Batas per file: {formatBytes(maxFileBytes)} · Format diizinkan: JPG, PNG, WebP, GIF, MP3, WAV, M4A, AAC, OGG, FLAC, MP4, WebM, MOV.
          </p>
        </CardContent>
      </Card>

      {canEdit ? (
        <Card>
          <CardContent className="space-y-3 py-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1 space-y-1">
                <label
                  htmlFor="media-upload-input"
                  className="block text-sm font-semibold text-ink"
                >
                  Unggah aset media baru
                </label>
                <input
                  ref={fileInputRef}
                  id="media-upload-input"
                  type="file"
                  accept={ACCEPT_ATTR}
                  disabled={uploading}
                  onChange={handleFilePick}
                  className="block w-full text-sm text-muted file:mr-3 file:min-h-9 file:rounded-[8px] file:border file:border-border file:bg-canvas file:px-3 file:text-sm file:font-medium file:text-ink hover:file:bg-border/40"
                />
                {selectedFile ? (
                  <p className="text-xs text-muted tabular-nums">
                    Dipilih: <span className="font-medium text-ink">{selectedFile.name}</span>{" "}
                    ({formatBytes(selectedFile.size)})
                  </p>
                ) : null}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <Button
                  variant="primary"
                  size="md"
                  disabled={!selectedFile || uploading}
                  onClick={() => void handleUpload()}
                >
                  {uploading ? `Mengunggah ${uploadProgress}%...` : "Unggah file"}
                </Button>
              </div>
            </div>

            {uploading ? (
              <div className="space-y-1">
                <div className="h-2 w-full overflow-hidden rounded-full bg-canvas ring-1 ring-border">
                  <div
                    className="h-full bg-app-accent transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <p className="text-xs text-muted tabular-nums">
                  Mengunggah ke penyimpanan privat... {uploadProgress}%
                </p>
              </div>
            ) : null}

            {uploadError ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <AlertBanner tone="danger" message={uploadError} />
                </div>
                {selectedFile && !uploading ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleUpload()}
                  >
                    Coba unggah lagi
                  </Button>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <AlertBanner
          tone="info"
          message="Anda masuk sebagai Viewer di workspace ini. Anda dapat melihat pratinjau dan mengunduh media tanpa hak unggah atau hapus."
        />
      )}

      {feedback ? (
        <AlertBanner tone={feedback.tone} message={feedback.message} />
      ) : null}

      <Card>
        <CardContent className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div role="tablist" aria-label="Filter tipe media" className="flex flex-wrap gap-1.5">
            {KIND_TABS.map((tab) => {
              const active = kindFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() =>
                    void fetchAssets({ kind: tab.value, q: appliedQuery, page: 1 })
                  }
                  className={`min-h-10 sm:min-h-9 rounded-[8px] border px-3 text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? "border-app-accent bg-app-accent/10 text-app-accent"
                      : "border-border bg-surface text-muted hover:bg-canvas hover:text-ink"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleSearchSubmit} className="flex flex-1 gap-2 sm:flex-initial">
              <label htmlFor="media-search" className="sr-only">
                Cari nama file media
              </label>
              <input
                id="media-search"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari nama file..."
                className="block min-w-0 flex-1 sm:w-52 min-h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-ink placeholder:text-muted/70 focus:border-app-accent"
              />
              <Button type="submit" variant="secondary" size="sm" disabled={loading}>
                Cari
              </Button>
            </form>

            <div
              role="group"
              aria-label="Mode tampilan media"
              className="inline-flex rounded-[8px] border border-border bg-surface p-0.5"
            >
              <button
                type="button"
                aria-pressed={viewMode === "grid"}
                onClick={() => setViewMode("grid")}
                className={`min-h-9 rounded-[6px] px-2.5 text-xs font-medium cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-app-accent/10 text-app-accent"
                    : "text-muted hover:text-ink"
                }`}
              >
                Grid
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
                className={`min-h-9 rounded-[6px] px-2.5 text-xs font-medium cursor-pointer ${
                  viewMode === "list"
                    ? "bg-app-accent/10 text-app-accent"
                    : "text-muted hover:text-ink"
                }`}
              >
                Daftar
              </button>
            </div>
          </div>
        </CardContent>
      </Card>

      {listError ? (
        <ErrorState
          title="Gagal memuat pustaka media"
          message={listError}
          onRetry={() =>
            void fetchAssets({ kind: kindFilter, q: appliedQuery, page })
          }
        />
      ) : loading ? (
        <LoadingSkeleton rows={4} />
      ) : items.length === 0 ? (
        <EmptyState
          title={
            hasFilter
              ? "Tidak ada aset media yang cocok"
              : "Pustaka media masih kosong"
          }
          description={
            hasFilter
              ? "Coba ubah filter jenis media atau kata kunci pencarian."
              : "Unggah thumbnail, voiceover, atau klip video draf agar dapat dilampirkan ke kartu produksi Anda."
          }
          action={
            hasFilter ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearchInput("");
                  void fetchAssets({ kind: "all", q: "", page: 1 });
                }}
              >
                Reset filter
              </Button>
            ) : undefined
          }
        />
      ) : viewMode === "grid" ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((asset) => {
            const fileUrl = getAssetFileUrl(workspace.id, asset.id, false);
            const downloadUrl = getAssetFileUrl(workspace.id, asset.id, true);
            return (
              <li key={asset.id}>
                <Card className="flex h-full flex-col overflow-hidden">
                  <div className="flex h-40 items-center justify-center border-b border-border bg-canvas">
                    {asset.kind === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={fileUrl}
                        alt={asset.filename}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 px-4 text-center">
                        <StatusBadge
                          tone="accent"
                          label={KIND_LABELS[asset.kind] ?? asset.mime}
                        />
                        <span className="text-xs text-muted">{asset.mime}</span>
                      </div>
                    )}
                  </div>

                  <CardContent className="flex flex-1 flex-col justify-between gap-3 py-3.5">
                    <div className="space-y-1">
                      <p className="truncate text-sm font-semibold text-ink" title={asset.filename}>
                        {asset.filename}
                      </p>
                      <p className="text-xs text-muted tabular-nums">
                        {formatBytes(asset.bytes)} ·{" "}
                        {asset.attached_count > 0
                          ? `Terpasang di ${asset.attached_count} konten`
                          : "Belum terpasang"}
                      </p>
                      <p className="text-[11px] text-muted tabular-nums">
                        {formatDateTimeInTimezone(asset.created_at, workspace.timezone)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setPreviewAsset(asset)}
                      >
                        Pratinjau
                      </Button>
                      <a
                        href={downloadUrl}
                        download={asset.filename}
                        className={buttonClasses("ghost", "sm")}
                      >
                        Unduh
                      </a>
                      {canEdit ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openDeleteModal(asset)}
                        >
                          Hapus
                        </Button>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-canvas text-xs font-semibold uppercase tracking-wider text-muted">
                  <th className="px-4 py-3">Nama File</th>
                  <th className="px-4 py-3">Tipe</th>
                  <th className="px-4 py-3">Ukuran</th>
                  <th className="px-4 py-3">Lampiran</th>
                  <th className="px-4 py-3">Diunggah</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((asset) => (
                  <tr key={asset.id} className="hover:bg-canvas/60">
                    <td className="px-4 py-3 font-medium text-ink">
                      {asset.filename}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted">
                      {KIND_LABELS[asset.kind] ?? asset.mime}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted tabular-nums whitespace-nowrap">
                      {formatBytes(asset.bytes)}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted tabular-nums">
                      {asset.attached_count > 0 ? `${asset.attached_count} konten` : "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted tabular-nums whitespace-nowrap">
                      {formatDateTimeInTimezone(asset.created_at, workspace.timezone)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setPreviewAsset(asset)}
                        >
                          Pratinjau
                        </Button>
                        <a
                          href={getAssetFileUrl(workspace.id, asset.id, true)}
                          download={asset.filename}
                          className={buttonClasses("ghost", "sm")}
                        >
                          Unduh
                        </a>
                        {canEdit ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openDeleteModal(asset)}
                          >
                            Hapus
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {totalPages > 1 ? (
        <div className="flex items-center justify-between pt-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1 || loading}
            onClick={() =>
              void fetchAssets({ kind: kindFilter, q: appliedQuery, page: page - 1 })
            }
          >
            Sebelumnya
          </Button>
          <span className="text-xs text-muted tabular-nums">
            Halaman {page} dari {totalPages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= totalPages || loading}
            onClick={() =>
              void fetchAssets({ kind: kindFilter, q: appliedQuery, page: page + 1 })
            }
          >
            Berikutnya
          </Button>
        </div>
      ) : null}

      {/* Safe Media Preview Dialog */}
      <ModalDialog
        open={previewAsset !== null}
        onClose={() => setPreviewAsset(null)}
        title={previewAsset?.filename ?? ""}
        description={
          previewAsset
            ? `${previewAsset.mime} · ${formatBytes(previewAsset.bytes)} · Diunggah ${formatDateTimeInTimezone(previewAsset.created_at, workspace.timezone)}`
            : ""
        }
        maxWidthClass="max-w-2xl"
      >
        {previewAsset ? (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-[10px] border border-border bg-canvas p-3">
              {previewAsset.kind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={getAssetFileUrl(workspace.id, previewAsset.id, false)}
                  alt={previewAsset.filename}
                  className="mx-auto max-h-[60vh] w-auto rounded-[6px] object-contain"
                />
              ) : previewAsset.kind === "audio" ? (
                <audio
                  controls
                  preload="metadata"
                  src={getAssetFileUrl(workspace.id, previewAsset.id, false)}
                  className="w-full"
                />
              ) : previewAsset.kind === "video" ? (
                <video
                  controls
                  preload="metadata"
                  src={getAssetFileUrl(workspace.id, previewAsset.id, false)}
                  className="mx-auto max-h-[60vh] w-full rounded-[6px]"
                />
              ) : (
                <p className="py-8 text-center text-sm text-muted">
                  Pratinjau tidak tersedia untuk format ini. Gunakan tombol Unduh.
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <a
                href={getAssetFileUrl(workspace.id, previewAsset.id, true)}
                download={previewAsset.filename}
                className={buttonClasses("primary", "sm")}
              >
                Unduh file
              </a>
            </div>
          </div>
        ) : null}
      </ModalDialog>

      {/* Delete Confirmation Dialog */}
      <ModalDialog
        open={deletingAsset !== null}
        onClose={() => {
          if (!deleting) setDeletingAsset(null);
        }}
        title="Hapus aset media?"
        description={
          deletingAsset
            ? `File "${deletingAsset.filename}" (${formatBytes(deletingAsset.bytes)}) akan dihapus dari penyimpanan privat workspace.`
            : ""
        }
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          {deleteNeedsForce ? (
            <AlertBanner
              tone="warning"
              message={`Aset ini masih terpasang pada ${deletingAsset?.attached_count ?? 1} konten. Melanjutkan penghapusan akan melepaskan lampiran aset dari konten tersebut sekaligus menghapus file.`}
            />
          ) : null}
          {deleteError ? (
            <AlertBanner tone="danger" message={deleteError} />
          ) : null}

          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={deleting}
              onClick={() => setDeletingAsset(null)}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
            >
              {deleting
                ? "Menghapus..."
                : deleteNeedsForce
                  ? "Lepaskan & hapus permanen"
                  : "Ya, hapus aset"}
            </Button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
