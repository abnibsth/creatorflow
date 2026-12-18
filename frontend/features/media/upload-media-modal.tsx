"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import {
  CheckCircle2Icon,
  FilmIcon,
  FolderIcon,
  ImageIcon,
  MusicIcon,
  RefreshCwIcon,
  UploadIcon,
  XIcon,
} from "@/components/ui/icons";
import { SelectField } from "@/components/ui/select";
import { uploadAssetWithProgress } from "@/lib/api/client";
import {
  ApiClientError,
  type AssetKind,
  type AssetStorageSnapshot,
  type MediaFolderItem,
} from "@/lib/api/types";
import { formatBytes } from "@/lib/timezones";

import {
  ALLOWED_MEDIA_FORMATS_LABEL,
  MEDIA_ACCEPT_ATTR,
  buildFolderSelectOptions,
  formatMediaDuration,
  inferLocalAssetKind,
  probeLocalMediaMetadata,
} from "./media-utils";

type UploadItemStatus = "queued" | "uploading" | "success" | "error" | "canceled";

interface QueuedUploadItem {
  id: string;
  file: File;
  kind: AssetKind;
  previewUrl: string | null;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  status: UploadItemStatus;
  progress: number;
  error: string | null;
}

interface UploadMediaModalProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  storage: AssetStorageSnapshot;
  folders: MediaFolderItem[];
  initialFolderId: string | null;
  initialFiles: File[];
  onBatchComplete: (nextStorage: AssetStorageSnapshot, uploadedCount: number) => void;
}

let queueIdCounter = 0;

function createQueuedItems(
  files: File[],
  maxFileBytes: number,
): QueuedUploadItem[] {
  return files.map((file) => {
    queueIdCounter += 1;
    const kind = inferLocalAssetKind(file);
    const previewUrl = kind === "image" ? URL.createObjectURL(file) : null;
    let initialError: string | null = null;
    let initialStatus: UploadItemStatus = "queued";

    if (file.size <= 0) {
      initialStatus = "error";
      initialError = "File kosong (0 byte).";
    } else if (file.size > maxFileBytes) {
      initialStatus = "error";
      initialError = `Melebihi batas ${formatBytes(maxFileBytes)} per file.`;
    }

    return {
      id: `q-${queueIdCounter}-${file.size}-${file.lastModified}`,
      file,
      kind,
      previewUrl,
      width: null,
      height: null,
      durationSeconds: null,
      status: initialStatus,
      progress: 0,
      error: initialError,
    };
  });
}

export function UploadMediaModal({
  open,
  onClose,
  workspaceId,
  storage,
  folders,
  initialFolderId,
  initialFiles,
  onBatchComplete,
}: UploadMediaModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const controllersRef = useRef<Map<string, AbortController>>(new Map());
  const previewUrlsRef = useRef<Set<string>>(new Set());

  const [destinationFolderId, setDestinationFolderId] = useState<string>(
    initialFolderId ?? "",
  );
  const [liveStorage, setLiveStorage] = useState<AssetStorageSnapshot>(storage);
  const [dragActive, setDragActive] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [uploadedTotal, setUploadedTotal] = useState(0);

  const [queue, setQueue] = useState<QueuedUploadItem[]>(() => {
    const created = createQueuedItems(initialFiles, storage.max_file_bytes);
    for (const item of created) {
      if (item.previewUrl) {
        previewUrlsRef.current.add(item.previewUrl);
      }
    }
    return created;
  });

  // Probe real local metadata asynchronously for initial dropped files.
  const probedIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    let active = true;
    for (const item of queue) {
      if (probedIdsRef.current.has(item.id)) continue;
      probedIdsRef.current.add(item.id);
      void probeLocalMediaMetadata(item.file).then((meta) => {
        if (!active) return;
        if (
          meta.width !== null ||
          meta.height !== null ||
          meta.durationSeconds !== null
        ) {
          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? {
                    ...q,
                    width: meta.width,
                    height: meta.height,
                    durationSeconds: meta.durationSeconds,
                  }
                : q,
            ),
          );
        }
      });
    }
    return () => {
      active = false;
    };
  }, [queue]);

  // Cleanup all object URLs and active XHR controllers on unmount.
  useEffect(() => {
    const urls = previewUrlsRef.current;
    const controllers = controllersRef.current;
    return () => {
      for (const controller of controllers.values()) {
        controller.abort();
      }
      controllers.clear();
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  const folderOptions = useMemo(
    () => [
      { value: "", label: "Semua media (Folder utama)" },
      ...buildFolderSelectOptions(folders),
    ],
    [folders],
  );

  const addFilesToQueue = (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;

    const newItems = createQueuedItems(list, liveStorage.max_file_bytes);
    for (const item of newItems) {
      if (item.previewUrl) {
        previewUrlsRef.current.add(item.previewUrl);
      }
    }
    setQueue((prev) => [...prev, ...newItems]);
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      addFilesToQueue(event.target.files);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDropZoneDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(true);
  };

  const handleDropZoneDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
  };

  const handleDropZoneDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    if (event.dataTransfer.files?.length) {
      addFilesToQueue(event.dataTransfer.files);
    }
  };

  const removeQueueItem = (itemId: string) => {
    const controller = controllersRef.current.get(itemId);
    if (controller) {
      controller.abort();
      controllersRef.current.delete(itemId);
    }
    setQueue((prev) => {
      const target = prev.find((q) => q.id === itemId);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((q) => q.id !== itemId);
    });
  };

  const cancelSingleUpload = (itemId: string) => {
    const controller = controllersRef.current.get(itemId);
    if (controller) {
      controller.abort();
      controllersRef.current.delete(itemId);
    }
  };

  const uploadSingleItem = async (
    item: QueuedUploadItem,
    folderId: string | null,
  ): Promise<AssetStorageSnapshot | null> => {
    if (item.file.size <= 0) {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id
            ? { ...q, status: "error", error: "File kosong (0 byte)." }
            : q,
        ),
      );
      return null;
    }

    if (item.file.size > liveStorage.max_file_bytes) {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id
            ? {
                ...q,
                status: "error",
                error: `Melebihi batas ${formatBytes(liveStorage.max_file_bytes)} per file.`,
              }
            : q,
        ),
      );
      return null;
    }

    const controller = new AbortController();
    controllersRef.current.set(item.id, controller);

    setQueue((prev) =>
      prev.map((q) =>
        q.id === item.id
          ? { ...q, status: "uploading", progress: 0, error: null }
          : q,
      ),
    );

    try {
      const res = await uploadAssetWithProgress(workspaceId, item.file, {
        folderId,
        width: item.width,
        height: item.height,
        durationSeconds: item.durationSeconds,
        signal: controller.signal,
        onProgress: (pct) => {
          setQueue((prev) =>
            prev.map((q) => (q.id === item.id ? { ...q, progress: pct } : q)),
          );
        },
      });

      controllersRef.current.delete(item.id);
      setLiveStorage(res.storage);
      setUploadedTotal((count) => count + 1);
      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id
            ? { ...q, status: "success", progress: 100, error: null }
            : q,
        ),
      );
      return res.storage;
    } catch (err) {
      controllersRef.current.delete(item.id);
      const isAborted =
        err instanceof ApiClientError && err.code === "UPLOAD_ABORTED";
      const message =
        err instanceof ApiClientError
          ? err.message
          : "Unggahan gagal. Coba unggah ulang.";

      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id
            ? {
                ...q,
                status: isAborted ? "canceled" : "error",
                error: isAborted ? "Dibatalkan" : message,
              }
            : q,
        ),
      );
      return null;
    }
  };

  const handleStartUploadAll = async () => {
    const targets = queue.filter((item) => item.status === "queued");
    if (targets.length === 0 || isRunning) return;

    setIsRunning(true);
    const targetFolder = destinationFolderId || null;
    let latestStorage = liveStorage;
    let succeededCount = 0;

    // Upload up to 2 files concurrently for speed while keeping quota checks smooth.
    const concurrency = 2;
    let cursor = 0;

    const worker = async () => {
      while (cursor < targets.length) {
        const nextItem = targets[cursor];
        cursor += 1;
        if (!nextItem) break;
        const updatedStorage = await uploadSingleItem(nextItem, targetFolder);
        if (updatedStorage) {
          latestStorage = updatedStorage;
          succeededCount += 1;
        }
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(concurrency, targets.length) }, () => worker()),
    );

    setIsRunning(false);
    if (succeededCount > 0) {
      onBatchComplete(latestStorage, succeededCount);
    }
  };

  const handleRetrySingle = async (item: QueuedUploadItem) => {
    if (item.status === "uploading") return;
    const updatedStorage = await uploadSingleItem(item, destinationFolderId || null);
    if (updatedStorage) {
      onBatchComplete(updatedStorage, 1);
    }
  };

  const remainingQuota = Math.max(0, liveStorage.quota_bytes - liveStorage.used_bytes);
  const queuedBytes = queue
    .filter((item) => item.status === "queued" || item.status === "uploading")
    .reduce((sum, item) => sum + item.file.size, 0);
  const quotaExceededInQueue = queuedBytes > remainingQuota;
  const pendingCount = queue.filter((item) => item.status === "queued").length;
  const uploadingCount = queue.filter((item) => item.status === "uploading").length;
  const failedCount = queue.filter((item) => item.status === "error").length;

  const handleSafeClose = () => {
    if (uploadingCount > 0) {
      for (const controller of controllersRef.current.values()) {
        controller.abort();
      }
      controllersRef.current.clear();
    }
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={handleSafeClose}
      title="Unggah media"
      description="Tambahkan gambar, video, atau audio ke pustaka privat workspace."
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Dropzone & accessible picker */}
        <div
          onDragOver={handleDropZoneDragOver}
          onDragLeave={handleDropZoneDragLeave}
          onDrop={handleDropZoneDrop}
          className={`rounded-[10px] border border-dashed p-5 text-center transition-colors ${
            dragActive
              ? "border-app-accent bg-app-accent/5"
              : "border-border bg-canvas/60 hover:border-app-accent/60"
          }`}
        >
          <input
            ref={fileInputRef}
            id="upload-media-modal-input"
            type="file"
            multiple
            accept={MEDIA_ACCEPT_ATTR}
            onChange={handleFileInputChange}
            className="sr-only"
          />

          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-[10px] border border-border bg-surface text-ink">
            <UploadIcon className="h-[18px] w-[18px]" />
          </div>

          <p className="mt-3 text-sm font-medium text-ink">
            Seret dan lepas file ke sini, atau{" "}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="font-semibold text-app-accent underline-offset-2 hover:underline cursor-pointer"
            >
              pilih dari perangkat
            </button>
          </p>
          <p className="mt-1 text-xs text-muted">
            Bisa pilih beberapa file sekaligus · Maks.{" "}
            <span className="font-medium text-ink tabular-nums">
              {formatBytes(liveStorage.max_file_bytes)}
            </span>{" "}
            per file
          </p>
          <p className="mt-1 text-[11px] text-muted">
            Format didukung: {ALLOWED_MEDIA_FORMATS_LABEL}
          </p>
        </div>

        {/* Destination folder + live remaining quota */}
        <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
          <SelectField
            id="upload-destination-folder"
            label="Folder tujuan"
            value={destinationFolderId}
            onChange={(e) => setDestinationFolderId(e.target.value)}
            options={folderOptions}
            disabled={isRunning || uploadingCount > 0}
          />
          <div className="rounded-[8px] border border-border bg-canvas/70 px-3 py-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Sisa kuota workspace</span>
              <span className="font-semibold text-ink tabular-nums">
                {formatBytes(remainingQuota)}
              </span>
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-muted tabular-nums">
              <span>Terpakai: {formatBytes(liveStorage.used_bytes)}</span>
              <span>Total: {formatBytes(liveStorage.quota_bytes)}</span>
            </div>
          </div>
        </div>

        {quotaExceededInQueue ? (
          <AlertBanner
            tone="warning"
            message={`Total antrean (${formatBytes(queuedBytes)}) melebihi sisa kuota (${formatBytes(remainingQuota)}). Hapus sebagian file dari antrean atau bersihkan media lama di Sampah.`}
          />
        ) : null}

        {/* Queued file list */}
        {queue.length > 0 ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>
                Daftar unggahan ({queue.length} file
                {uploadedTotal > 0 ? ` · ${uploadedTotal} selesai` : ""}
                {failedCount > 0 ? ` · ${failedCount} gagal` : ""})
              </span>
              {!isRunning && uploadingCount === 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    for (const item of queue) {
                      if (item.previewUrl) {
                        URL.revokeObjectURL(item.previewUrl);
                        previewUrlsRef.current.delete(item.previewUrl);
                      }
                    }
                    setQueue([]);
                  }}
                  className="text-xs font-medium text-muted hover:text-ink cursor-pointer"
                >
                  Bersihkan daftar
                </button>
              ) : null}
            </div>

            <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {queue.map((item) => {
                const durationLabel = formatMediaDuration(item.durationSeconds);
                return (
                  <li
                    key={item.id}
                    className="flex items-center gap-3 rounded-[10px] border border-border bg-surface p-2.5"
                  >
                    {/* Preview thumb */}
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-border bg-canvas text-muted">
                      {item.previewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="h-full w-full object-cover"
                        />
                      ) : item.kind === "video" ? (
                        <FilmIcon className="h-[18px] w-[18px]" />
                      ) : item.kind === "audio" ? (
                        <MusicIcon className="h-[18px] w-[18px]" />
                      ) : (
                        <ImageIcon className="h-[18px] w-[18px]" />
                      )}
                    </div>

                    {/* Details + progress */}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className="truncate text-sm font-medium text-ink"
                          title={item.file.name}
                        >
                          {item.file.name}
                        </p>
                        <span className="shrink-0 text-xs text-muted tabular-nums">
                          {formatBytes(item.file.size)}
                          {item.width && item.height
                            ? ` · ${item.width}×${item.height}`
                            : ""}
                          {durationLabel ? ` · ${durationLabel}` : ""}
                        </span>
                      </div>

                      {item.status === "uploading" ? (
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-canvas ring-1 ring-border/70">
                            <div
                              className="h-full bg-app-accent transition-all duration-150"
                              style={{ width: `${item.progress}%` }}
                            />
                          </div>
                          <span className="w-9 text-right text-[11px] font-medium text-app-accent tabular-nums">
                            {item.progress}%
                          </span>
                        </div>
                      ) : item.status === "success" ? (
                        <p className="inline-flex items-center gap-1 text-xs font-medium text-success">
                          <CheckCircle2Icon className="h-3.5 w-3.5" />
                          Berhasil diunggah
                        </p>
                      ) : item.status === "error" ? (
                        <p className="text-xs text-danger">{item.error}</p>
                      ) : item.status === "canceled" ? (
                        <p className="text-xs text-muted">Unggahan dibatalkan</p>
                      ) : (
                        <p className="text-xs text-muted">Siap diunggah</p>
                      )}
                    </div>

                    {/* Item actions */}
                    <div className="flex shrink-0 items-center gap-1">
                      {item.status === "uploading" ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => cancelSingleUpload(item.id)}
                          aria-label={`Batalkan unggahan ${item.file.name}`}
                        >
                          Batal
                        </Button>
                      ) : null}

                      {(item.status === "error" || item.status === "canceled") &&
                      item.file.size > 0 &&
                      item.file.size <= liveStorage.max_file_bytes ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleRetrySingle(item)}
                          aria-label={`Coba lagi unggah ${item.file.name}`}
                        >
                          <RefreshCwIcon className="h-3.5 w-3.5" />
                          Coba lagi
                        </Button>
                      ) : null}

                      {item.status !== "uploading" ? (
                        <button
                          type="button"
                          onClick={() => removeQueueItem(item.id)}
                          aria-label={`Hapus ${item.file.name} dari daftar`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-muted hover:bg-canvas hover:text-ink cursor-pointer"
                        >
                          <XIcon className="h-4 w-4" />
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {/* Modal footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <div className="inline-flex items-center gap-1.5 text-xs text-muted">
            <FolderIcon className="h-3.5 w-3.5" />
            <span>
              Tujuan:{" "}
              <strong className="font-medium text-ink">
                {folderOptions.find((o) => o.value === destinationFolderId)
                  ?.label ?? "Semua media"}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={handleSafeClose}>
              {uploadedTotal > 0 && pendingCount === 0 && uploadingCount === 0
                ? "Selesai"
                : "Tutup"}
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={
                pendingCount === 0 ||
                isRunning ||
                uploadingCount > 0 ||
                quotaExceededInQueue
              }
              onClick={() => void handleStartUploadAll()}
            >
              <UploadIcon className="h-4 w-4" />
              {isRunning || uploadingCount > 0
                ? `Mengunggah (${uploadingCount})...`
                : pendingCount > 0
                  ? `Unggah ${pendingCount} file`
                  : "Unggah"}
            </Button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
