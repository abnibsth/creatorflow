"use client";

import Link from "next/link";
import { useRef, useState, type ChangeEvent } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ModalDialog } from "@/components/ui/dialog";
import { EmptyState, LoadingSkeleton } from "@/components/ui/state-panel";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  attachAssetToContent,
  detachAssetFromContent,
  getAssetFileUrl,
  listAssets,
  uploadAssetWithProgress,
} from "@/lib/api/client";
import {
  ApiClientError,
  type AssetItem,
  type WorkspaceSummary,
} from "@/lib/api/types";
import { formatDateTimeInTimezone } from "@/lib/production-meta";
import { formatBytes } from "@/lib/timezones";

const ACCEPT_ATTR =
  "image/jpeg,image/png,image/webp,image/gif,audio/mpeg,audio/wav,audio/mp4,audio/aac,audio/ogg,audio/webm,audio/flac,video/mp4,video/webm,video/quicktime";

const KIND_LABELS: Record<string, string> = {
  image: "Gambar",
  audio: "Audio",
  video: "Video",
};

interface AssetsPanelProps {
  workspace: WorkspaceSummary;
  contentId: string;
  canEdit: boolean;
  assets: AssetItem[];
  onAssetsChange: (items: AssetItem[]) => void;
  onActivityChanged: () => void;
}

export function AssetsPanel({
  workspace,
  contentId,
  canEdit,
  assets,
  onAssetsChange,
  onActivityChanged,
}: AssetsPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "danger" | "info";
    message: string;
  } | null>(null);

  const [previewAsset, setPreviewAsset] = useState<AssetItem | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [libraryItems, setLibraryItems] = useState<AssetItem[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    setSelectedFile(event.target.files?.[0] ?? null);
    setUploadProgress(0);
    setFeedback(null);
  };

  const handleUploadAndAttach = async () => {
    if (!canEdit || !selectedFile) return;
    setFeedback(null);
    setUploading(true);
    setUploadProgress(0);

    try {
      const result = await uploadAssetWithProgress(workspace.id, selectedFile, {
        contentId,
        onProgress: (pct) => setUploadProgress(pct),
      });
      onAssetsChange([result.asset, ...assets]);
      onActivityChanged();
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      setFeedback({
        tone: "success",
        message: `"${result.asset.filename}" diunggah dan langsung dilampirkan ke konten ini.`,
      });
    } catch (err) {
      setFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal mengunggah aset media.",
      });
    } finally {
      setUploading(false);
    }
  };

  const openLibraryPicker = async () => {
    setPickerOpen(true);
    setLibraryLoading(true);
    setLibraryError(null);
    try {
      const res = await listAssets(workspace.id, { page: 1, per_page: 50 });
      setLibraryItems(res.data);
    } catch (err) {
      setLibraryError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal memuat pustaka media workspace.",
      );
    } finally {
      setLibraryLoading(false);
    }
  };

  const handleAttachExisting = async (asset: AssetItem) => {
    setBusyId(asset.id);
    setFeedback(null);
    try {
      const result = await attachAssetToContent(workspace.id, contentId, asset.id);
      if (!assets.some((item) => item.id === result.asset.id)) {
        onAssetsChange([result.asset, ...assets]);
      }
      onActivityChanged();
      setPickerOpen(false);
      setFeedback({
        tone: "success",
        message: `"${result.asset.filename}" dilampirkan ke konten.`,
      });
    } catch (err) {
      setLibraryError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal melampirkan aset.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDetach = async (asset: AssetItem) => {
    setBusyId(asset.id);
    setFeedback(null);
    try {
      await detachAssetFromContent(workspace.id, contentId, asset.id);
      onAssetsChange(assets.filter((item) => item.id !== asset.id));
      onActivityChanged();
      setFeedback({
        tone: "info",
        message: `"${asset.filename}" dilepaskan dari konten (file tetap tersedia di Pustaka Media).`,
      });
    } catch (err) {
      setFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal melepaskan lampiran aset.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const attachedIds = new Set(assets.map((a) => a.id));

  return (
    <div className="space-y-5">
      {feedback ? (
        <AlertBanner tone={feedback.tone} message={feedback.message} />
      ) : null}

      {canEdit ? (
        <Card>
          <CardContent className="space-y-3 py-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1 space-y-1">
                <label
                  htmlFor="content-asset-upload"
                  className="block text-sm font-semibold text-ink"
                >
                  Unggah &amp; lampirkan aset langsung
                </label>
                <input
                  ref={fileInputRef}
                  id="content-asset-upload"
                  type="file"
                  accept={ACCEPT_ATTR}
                  disabled={uploading}
                  onChange={handleFileChange}
                  className="block w-full text-sm text-muted file:mr-3 file:min-h-9 file:rounded-[8px] file:border file:border-border file:bg-canvas file:px-3 file:text-sm file:font-medium file:text-ink"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={uploading}
                  onClick={() => void openLibraryPicker()}
                >
                  Pilih dari Pustaka Media
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!selectedFile || uploading}
                  onClick={() => void handleUploadAndAttach()}
                >
                  {uploading ? `Mengunggah ${uploadProgress}%...` : "Unggah & lampirkan"}
                </Button>
              </div>
            </div>

            {uploading ? (
              <div className="h-2 w-full overflow-hidden rounded-full bg-canvas ring-1 ring-border">
                <div
                  className="h-full bg-app-accent transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold tracking-tight text-ink">
          Aset Terlampir ({assets.length})
        </h3>
        <Link
          href={`/app/${workspace.id}/media`}
          className={buttonClasses("ghost", "sm")}
        >
          Buka Pustaka Media →
        </Link>
      </div>

      {assets.length === 0 ? (
        <EmptyState
          title="Belum ada aset media terlampir"
          description="Unggah thumbnail, rekaman voiceover, atau video draf untuk konten ini, atau pilih file yang sudah ada di Pustaka Media."
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {assets.map((asset) => {
            const fileUrl = getAssetFileUrl(workspace.id, asset.id, false);
            const downloadUrl = getAssetFileUrl(workspace.id, asset.id, true);
            const isBusy = busyId === asset.id;

            return (
              <li key={asset.id}>
                <Card className="overflow-hidden">
                  <div className="flex h-32 items-center justify-center border-b border-border bg-canvas">
                    {asset.kind === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={fileUrl}
                        alt={asset.filename}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <StatusBadge
                        tone="accent"
                        label={KIND_LABELS[asset.kind] ?? asset.mime}
                      />
                    )}
                  </div>
                  <CardContent className="space-y-3 py-3">
                    <div className="space-y-0.5">
                      <p className="truncate text-sm font-semibold text-ink" title={asset.filename}>
                        {asset.filename}
                      </p>
                      <p className="text-xs text-muted tabular-nums">
                        {formatBytes(asset.bytes)} · {asset.mime}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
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
                          disabled={isBusy}
                          onClick={() => void handleDetach(asset)}
                        >
                          Lepaskan
                        </Button>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {/* Existing library picker modal */}
      <ModalDialog
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Lampirkan dari Pustaka Media"
        description="Pilih aset privat yang sudah diunggah di workspace ini."
      >
        {libraryError ? (
          <AlertBanner tone="danger" message={libraryError} />
        ) : libraryLoading ? (
          <LoadingSkeleton rows={4} />
        ) : libraryItems.length === 0 ? (
          <EmptyState
            title="Pustaka Media masih kosong"
            description="Unggah file terlebih dahulu agar dapat dilampirkan ke konten."
          />
        ) : (
          <ul className="divide-y divide-border rounded-[8px] border border-border">
            {libraryItems.map((item) => {
              const already = attachedIds.has(item.id);
              return (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">
                      {item.filename}
                    </p>
                    <p className="text-xs text-muted tabular-nums">
                      {KIND_LABELS[item.kind] ?? item.mime} · {formatBytes(item.bytes)} ·{" "}
                      {formatDateTimeInTimezone(item.created_at, workspace.timezone)}
                    </p>
                  </div>
                  <Button
                    variant={already ? "ghost" : "secondary"}
                    size="sm"
                    disabled={already || busyId === item.id}
                    onClick={() => void handleAttachExisting(item)}
                  >
                    {already ? "Terlampir" : "Lampirkan"}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </ModalDialog>

      {/* Preview dialog */}
      <ModalDialog
        open={previewAsset !== null}
        onClose={() => setPreviewAsset(null)}
        title={previewAsset?.filename ?? ""}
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
              ) : null}
            </div>
            <div className="flex justify-end">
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
    </div>
  );
}
