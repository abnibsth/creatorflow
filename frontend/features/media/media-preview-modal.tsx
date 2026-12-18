"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button, buttonClasses } from "@/components/ui/button";
import {
  CheckIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FilmIcon,
  FolderIcon,
  FolderInputIcon,
  Link2Icon,
  MusicIcon,
  PauseIcon,
  PenLineIcon,
  PlayIcon,
  RotateCcwIcon,
  StarIcon,
  Trash2Icon,
  UnlinkIcon,
  XIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "@/components/ui/icons";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  attachAssetToContent,
  detachAssetFromContent,
  getAssetDetail,
  getAssetFileUrl,
  listContents,
  updateAsset,
} from "@/lib/api/client";
import {
  ApiClientError,
  type AssetDetailData,
  type AssetItem,
  type ContentItem,
  type WorkspaceSummary,
} from "@/lib/api/types";
import {
  CONTENT_STAGE_LABELS,
  formatDateTimeInTimezone,
} from "@/lib/production-meta";
import { formatBytes } from "@/lib/timezones";

import {
  ASSET_KIND_LABELS,
  formatMediaDuration,
  getFileExtensionLabel,
} from "./media-utils";

const ZOOM_LEVELS = [1, 1.5, 2] as const;

interface AudioWaveformPlayerProps {
  src: string;
  filename: string;
  downloadUrl: string;
  onDurationDetected: (seconds: number) => void;
}

function AudioWaveformPlayer({
  src,
  filename,
  downloadUrl,
  onDurationDetected,
}: AudioWaveformPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [peaks, setPeaks] = useState<number[] | null>(null);
  const [decoding, setDecoding] = useState(true);
  const [playbackError, setPlaybackError] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Decode actual private audio bytes with Web Audio API to derive authentic waveform peaks.
  useEffect(() => {
    const controller = new AbortController();
    let audioCtx: AudioContext | null = null;

    const decode = async () => {
      try {
        const res = await fetch(src, {
          credentials: "include",
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error("failed to fetch audio");
        }
        const arrayBuffer = await res.arrayBuffer();
        const AudioContextCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioContextCtor) {
          setPeaks(null);
          return;
        }
        audioCtx = new AudioContextCtor();
        const decoded = await audioCtx.decodeAudioData(arrayBuffer);
        if (controller.signal.aborted) return;

        if (Number.isFinite(decoded.duration) && decoded.duration >= 0) {
          onDurationDetected(Math.round(decoded.duration));
        }

        const channelData = decoded.getChannelData(0);
        const barCount = 64;
        const blockSize = Math.max(1, Math.floor(channelData.length / barCount));
        const computed: number[] = [];
        let maxPeak = 0;

        for (let i = 0; i < barCount; i += 1) {
          const start = i * blockSize;
          const end = Math.min(channelData.length, start + blockSize);
          let peak = 0;
          for (let j = start; j < end; j += 1) {
            const abs = Math.abs(channelData[j] ?? 0);
            if (abs > peak) peak = abs;
          }
          computed.push(peak);
          if (peak > maxPeak) maxPeak = peak;
        }

        const normalized = computed.map((p) =>
          maxPeak > 0 ? Math.max(0.08, p / maxPeak) : 0.1,
        );
        setPeaks(normalized);
      } catch {
        if (!controller.signal.aborted) {
          setPeaks(null);
        }
      } finally {
        if (audioCtx) {
          void audioCtx.close().catch(() => {});
        }
        if (!controller.signal.aborted) {
          setDecoding(false);
        }
      }
    };

    void decode();
    return () => {
      controller.abort();
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
      }
    };
  }, [src, onDurationDetected]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio.play().catch(() => setPlaybackError(true));
    } else {
      audio.pause();
    }
  };

  const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  if (playbackError) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 p-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-surface text-muted">
          <MusicIcon className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium text-ink">
            Browser tidak mendukung pemutaran format audio ini
          </p>
          <p className="text-xs text-muted">
            Unduh file untuk memutarnya di aplikasi audio perangkatmu.
          </p>
        </div>
        <a
          href={downloadUrl}
          download={filename}
          className={buttonClasses("primary", "sm")}
        >
          <DownloadIcon className="h-4 w-4" />
          Unduh audio
        </a>
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-xl flex-col gap-5 rounded-[12px] border border-border bg-surface p-6">
      <div className="flex items-center gap-3.5">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? "Jeda audio" : "Putar audio"}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-app-accent text-white transition-opacity hover:opacity-90 cursor-pointer"
        >
          {playing ? (
            <PauseIcon className="h-4 w-4" />
          ) : (
            <PlayIcon className="h-4 w-4 translate-x-0.5" />
          )}
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-ink">{filename}</p>
          <p className="text-xs text-muted tabular-nums">
            {formatMediaDuration(currentTime) ?? "0:00"} /{" "}
            {formatMediaDuration(duration) ?? "—"}
          </p>
        </div>
      </div>

      {/* Authentic decoded waveform when Web Audio decoding succeeded */}
      {decoding ? (
        <div className="flex h-16 items-center justify-center rounded-[8px] border border-border bg-canvas/70 text-xs text-muted">
          Memuat gelombang audio...
        </div>
      ) : peaks ? (
        <div
          role="slider"
          tabIndex={0}
          aria-label="Posisi pemutaran audio"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          onClick={(event) => {
            const audio = audioRef.current;
            if (!audio || duration <= 0) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const ratio = Math.max(
              0,
              Math.min(1, (event.clientX - rect.left) / rect.width),
            );
            audio.currentTime = ratio * duration;
            setCurrentTime(audio.currentTime);
          }}
          onKeyDown={(event) => {
            const audio = audioRef.current;
            if (!audio || duration <= 0) return;
            if (event.key === "ArrowRight") {
              event.preventDefault();
              audio.currentTime = Math.min(duration, audio.currentTime + 5);
            } else if (event.key === "ArrowLeft") {
              event.preventDefault();
              audio.currentTime = Math.max(0, audio.currentTime - 5);
            }
          }}
          className="flex h-16 cursor-pointer items-end gap-[3px] rounded-[8px] border border-border bg-canvas px-3 py-2.5"
        >
          {peaks.map((peak, index) => {
            const barPos = (index + 0.5) / peaks.length;
            const active = barPos <= progressRatio;
            return (
              <span
                key={index}
                className={`flex-1 rounded-full transition-colors ${
                  active ? "bg-app-accent" : "bg-border"
                }`}
                style={{ height: `${Math.round(peak * 100)}%` }}
              />
            );
          })}
        </div>
      ) : null}

      <audio
        ref={audioRef}
        controls
        preload="metadata"
        src={src}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d >= 0) {
            setDuration(d);
            onDurationDetected(Math.round(d));
          }
        }}
        onError={() => setPlaybackError(true)}
        className="w-full"
      />
    </div>
  );
}

interface MediaPreviewModalProps {
  workspace: WorkspaceSummary;
  asset: AssetItem;
  canEdit: boolean;
  onClose: () => void;
  onAssetUpdated: (asset: AssetItem) => void;
  onRequestMove: (asset: AssetItem) => void;
  onRequestTrash: (asset: AssetItem) => void;
  onRequestRestore: (asset: AssetItem) => void;
  onRequestPermanentDelete: (asset: AssetItem) => void;
}

export function MediaPreviewModal({
  workspace,
  asset,
  canEdit,
  onClose,
  onAssetUpdated,
  onRequestMove,
  onRequestTrash,
  onRequestRestore,
  onRequestPermanentDelete,
}: MediaPreviewModalProps) {
  const titleId = useId();
  const [detail, setDetail] = useState<AssetDetailData | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(true);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [zoomMode, setZoomMode] = useState<"fit" | number>("fit");
  const [mediaLoadError, setMediaLoadError] = useState(false);
  const [detectedDims, setDetectedDims] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [detectedDuration, setDetectedDuration] = useState<number | null>(null);

  // Inline rename state
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(asset.filename);
  const [savingRename, setSavingRename] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Attach to content state
  const [contentsList, setContentsList] = useState<ContentItem[] | null>(null);
  const [loadingContents, setLoadingContents] = useState(
    () => canEdit && !Boolean(asset.trashed_at),
  );
  const [selectedContentId, setSelectedContentId] = useState("");
  const [attaching, setAttaching] = useState(false);
  const [detachingContentId, setDetachingContentId] = useState<string | null>(null);

  const currentAsset = detail?.asset ?? asset;
  const isTrashed = Boolean(currentAsset.trashed_at);
  const fileUrl = getAssetFileUrl(workspace.id, currentAsset.id, false);
  const downloadUrl = getAssetFileUrl(workspace.id, currentAsset.id, true);

  // Close on Escape
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !renaming) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, renaming]);

  // Fetch full detail + usages from backend
  useEffect(() => {
    const controller = new AbortController();
    void getAssetDetail(workspace.id, asset.id, controller.signal)
      .then((loaded) => {
        if (!controller.signal.aborted) {
          setDetail(loaded);
          setRenameValue(loaded.asset.filename);
          setDetailError(null);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setDetailError(
            err instanceof ApiClientError
              ? err.message
              : "Gagal memuat detail penggunaan aset.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingDetail(false);
        }
      });

    return () => controller.abort();
  }, [workspace.id, asset.id]);

  // Load workspace contents for attach picker when editor opens active asset
  useEffect(() => {
    if (!canEdit || isTrashed) return;
    const controller = new AbortController();
    void listContents(
      workspace.id,
      { archived: "false", page: 1, per_page: 100 },
      controller.signal,
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setContentsList(res.data);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setContentsList([]);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingContents(false);
        }
      });

    return () => controller.abort();
  }, [workspace.id, canEdit, isTrashed]);

  const refreshDetail = async () => {
    try {
      const loaded = await getAssetDetail(workspace.id, currentAsset.id);
      setDetail(loaded);
      onAssetUpdated(loaded.asset);
    } catch {
      // Non-fatal refresh error
    }
  };

  const handleSaveRename = async () => {
    const trimmed = renameValue.trim();
    if (!trimmed || trimmed === currentAsset.filename) {
      setRenaming(false);
      setRenameValue(currentAsset.filename);
      return;
    }

    setSavingRename(true);
    setActionError(null);
    try {
      const updated = await updateAsset(workspace.id, currentAsset.id, {
        filename: trimmed,
      });
      setDetail((prev) => (prev ? { ...prev, asset: updated } : prev));
      onAssetUpdated(updated);
      setRenaming(false);
      setActionSuccess("Nama file diperbarui.");
    } catch (err) {
      setActionError(
        err instanceof ApiClientError ? err.message : "Gagal mengubah nama file.",
      );
    } finally {
      setSavingRename(false);
    }
  };

  const handleToggleFavorite = async () => {
    setActionError(null);
    try {
      const updated = await updateAsset(workspace.id, currentAsset.id, {
        is_favorite: !currentAsset.is_favorite,
      });
      setDetail((prev) => (prev ? { ...prev, asset: updated } : prev));
      onAssetUpdated(updated);
    } catch (err) {
      setActionError(
        err instanceof ApiClientError ? err.message : "Gagal memperbarui favorit.",
      );
    }
  };

  const handleAttachToContent = async () => {
    if (!selectedContentId || attaching) return;
    setAttaching(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      await attachAssetToContent(workspace.id, selectedContentId, currentAsset.id);
      setSelectedContentId("");
      setActionSuccess("Aset berhasil dilampirkan ke konten produksi.");
      await refreshDetail();
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal melampirkan aset ke konten.",
      );
    } finally {
      setAttaching(false);
    }
  };

  const handleDetachFromContent = async (contentId: string, title: string) => {
    setDetachingContentId(contentId);
    setActionError(null);
    setActionSuccess(null);
    try {
      await detachAssetFromContent(workspace.id, contentId, currentAsset.id);
      setActionSuccess(
        `Aset dilepaskan dari "${title}". File tetap tersimpan di Pustaka Media.`,
      );
      await refreshDetail();
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal melepaskan lampiran aset.",
      );
    } finally {
      setDetachingContentId(null);
    }
  };

  const displayWidth = currentAsset.width ?? detectedDims?.width ?? null;
  const displayHeight = currentAsset.height ?? detectedDims?.height ?? null;
  const displayDuration = formatMediaDuration(
    currentAsset.duration_seconds ?? detectedDuration,
  );

  const attachedContentIds = new Set(
    (detail?.usages ?? [])
      .filter((u) => u.usage_type === "attachment")
      .map((u) => u.content_id),
  );
  const attachableContents = (contentsList ?? []).filter(
    (c) => !attachedContentIds.has(c.id),
  );

  const stepZoom = (dir: 1 | -1) => {
    if (zoomMode === "fit") {
      setZoomMode(dir > 0 ? 1.5 : 1);
      return;
    }
    const idx = ZOOM_LEVELS.indexOf(zoomMode as (typeof ZOOM_LEVELS)[number]);
    const nextIdx = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, idx + dir));
    setZoomMode(ZOOM_LEVELS[nextIdx] ?? 1);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-3 backdrop-blur-[2px] sm:p-5"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[12px] border border-border bg-surface shadow-[0_20px_50px_rgba(20,23,25,0.28)]"
      >
        {/* Compact modal header bar */}
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex shrink-0 items-center rounded-[6px] border border-border bg-canvas px-2 py-0.5 text-[11px] font-semibold text-muted">
              {getFileExtensionLabel(currentAsset.filename, currentAsset.mime)}
            </span>
            <h2
              id={titleId}
              className="truncate text-sm font-semibold text-ink sm:text-[15px]"
              title={currentAsset.filename}
            >
              {currentAsset.filename}
            </h2>
            {isTrashed ? (
              <StatusBadge tone="warning" label="Di sampah" />
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {currentAsset.kind === "image" && !mediaLoadError ? (
              <div className="hidden items-center gap-0.5 rounded-[8px] border border-border bg-canvas p-0.5 sm:inline-flex">
                <button
                  type="button"
                  onClick={() => stepZoom(-1)}
                  aria-label="Perkecil gambar"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-muted hover:bg-surface hover:text-ink cursor-pointer"
                >
                  <ZoomOutIcon className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomMode("fit")}
                  className={`h-7 rounded-[6px] px-2 text-xs font-medium cursor-pointer ${
                    zoomMode === "fit"
                      ? "bg-surface text-ink shadow-2xs"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  Pas
                </button>
                {ZOOM_LEVELS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setZoomMode(lvl)}
                    className={`h-7 rounded-[6px] px-2 text-xs font-medium tabular-nums cursor-pointer ${
                      zoomMode === lvl
                        ? "bg-surface text-ink shadow-2xs"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    {Math.round(lvl * 100)}%
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => stepZoom(1)}
                  aria-label="Perbesar gambar"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-muted hover:bg-surface hover:text-ink cursor-pointer"
                >
                  <ZoomInIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}

            <a
              href={downloadUrl}
              download={currentAsset.filename}
              className={buttonClasses("secondary", "sm")}
            >
              <DownloadIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Unduh</span>
            </a>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-muted hover:bg-canvas hover:text-ink cursor-pointer"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Two-column body: media stage left + metadata & integration panel right */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
          {/* Media preview stage */}
          <div
            className={`relative flex min-h-[280px] flex-1 items-center justify-center overflow-auto p-4 sm:min-h-[360px] lg:min-h-0 ${
              currentAsset.kind === "audio"
                ? "bg-canvas"
                : "bg-[#111417]"
            }`}
          >
            {mediaLoadError ? (
              <div className="flex max-w-sm flex-col items-center gap-3 rounded-[10px] border border-border bg-surface p-6 text-center">
                <FilmIcon className="h-7 w-7 text-muted" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-ink">
                    Pratinjau tidak dapat ditampilkan di browser
                  </p>
                  <p className="text-xs text-muted">
                    Format atau codec file ini belum didukung langsung oleh browser. Kamu tetap bisa mengunduh file aslinya.
                  </p>
                </div>
                <a
                  href={downloadUrl}
                  download={currentAsset.filename}
                  className={buttonClasses("primary", "sm")}
                >
                  <DownloadIcon className="h-4 w-4" />
                  Unduh file
                </a>
              </div>
            ) : currentAsset.kind === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={fileUrl}
                alt={currentAsset.filename}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                    setDetectedDims({
                      width: img.naturalWidth,
                      height: img.naturalHeight,
                    });
                  }
                }}
                onError={() => setMediaLoadError(true)}
                style={
                  zoomMode === "fit"
                    ? undefined
                    : {
                        width: `${Math.round(zoomMode * 100)}%`,
                        maxWidth: "none",
                      }
                }
                className={
                  zoomMode === "fit"
                    ? "max-h-[68vh] w-auto max-w-full rounded-[6px] object-contain"
                    : "h-auto rounded-[6px] object-contain"
                }
              />
            ) : currentAsset.kind === "video" ? (
              <video
                controls
                preload="metadata"
                playsInline
                src={fileUrl}
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  if (v.videoWidth > 0 && v.videoHeight > 0) {
                    setDetectedDims({
                      width: v.videoWidth,
                      height: v.videoHeight,
                    });
                  }
                  if (Number.isFinite(v.duration) && v.duration >= 0) {
                    setDetectedDuration(Math.round(v.duration));
                  }
                }}
                onError={() => setMediaLoadError(true)}
                className="max-h-[68vh] w-full rounded-[6px] bg-black"
              />
            ) : currentAsset.kind === "audio" ? (
              <AudioWaveformPlayer
                src={fileUrl}
                filename={currentAsset.filename}
                downloadUrl={downloadUrl}
                onDurationDetected={setDetectedDuration}
              />
            ) : (
              <div className="flex flex-col items-center gap-3 rounded-[10px] border border-border bg-surface p-6 text-center">
                <p className="text-sm text-muted">
                  Pratinjau tidak tersedia untuk format ini.
                </p>
                <a
                  href={downloadUrl}
                  download={currentAsset.filename}
                  className={buttonClasses("primary", "sm")}
                >
                  Unduh file
                </a>
              </div>
            )}
          </div>

          {/* Dedicated right metadata & production integration panel */}
          <aside className="flex w-full shrink-0 flex-col gap-5 border-t border-border bg-surface p-4 lg:w-[340px] lg:overflow-y-auto lg:border-t-0 lg:border-l">
            {actionError ? (
              <AlertBanner tone="danger" message={actionError} />
            ) : null}
            {actionSuccess ? (
              <AlertBanner tone="success" message={actionSuccess} />
            ) : null}

            {/* Filename & quick actions */}
            <div className="space-y-3">
              {renaming ? (
                <div className="space-y-2">
                  <label
                    htmlFor="preview-inline-rename"
                    className="block text-xs font-medium text-muted"
                  >
                    Ubah nama file
                  </label>
                  <input
                    id="preview-inline-rename"
                    type="text"
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleSaveRename();
                      } else if (e.key === "Escape") {
                        setRenaming(false);
                        setRenameValue(currentAsset.filename);
                      }
                    }}
                    disabled={savingRename}
                    autoFocus
                    className="block min-h-9 w-full rounded-[8px] border border-app-accent bg-surface px-2.5 text-sm text-ink focus:outline-none"
                  />
                  <div className="flex justify-end gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={savingRename}
                      onClick={() => {
                        setRenaming(false);
                        setRenameValue(currentAsset.filename);
                      }}
                    >
                      Batal
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={savingRename}
                      onClick={() => void handleSaveRename()}
                    >
                      <CheckIcon className="h-3.5 w-3.5" />
                      Simpan
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-semibold text-ink">
                      {currentAsset.filename}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {ASSET_KIND_LABELS[currentAsset.kind] ?? "Media"} ·{" "}
                      {formatBytes(currentAsset.bytes)}
                    </p>
                  </div>
                  {canEdit && !isTrashed ? (
                    <button
                      type="button"
                      onClick={() => {
                        setRenameValue(currentAsset.filename);
                        setRenaming(true);
                      }}
                      aria-label="Ubah nama file"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-muted hover:bg-canvas hover:text-ink cursor-pointer"
                    >
                      <PenLineIcon className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              )}

              {canEdit ? (
                <div className="flex flex-wrap gap-1.5">
                  {!isTrashed ? (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleToggleFavorite()}
                      >
                        <StarIcon
                          filled={Boolean(currentAsset.is_favorite)}
                          className={`h-3.5 w-3.5 ${
                            currentAsset.is_favorite ? "text-warning" : ""
                          }`}
                        />
                        {currentAsset.is_favorite ? "Favorit" : "Tandai favorit"}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => onRequestMove(currentAsset)}
                      >
                        <FolderInputIcon className="h-3.5 w-3.5" />
                        Pindahkan
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onRequestTrash(currentAsset)}
                      >
                        <Trash2Icon className="h-3.5 w-3.5 text-danger" />
                        <span className="text-danger">Sampah</span>
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => onRequestRestore(currentAsset)}
                      >
                        <RotateCcwIcon className="h-3.5 w-3.5" />
                        Pulihkan
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => onRequestPermanentDelete(currentAsset)}
                      >
                        <Trash2Icon className="h-3.5 w-3.5" />
                        Hapus permanen
                      </Button>
                    </>
                  )}
                </div>
              ) : null}
            </div>

            {/* Metadata specs */}
            <div className="space-y-2 border-t border-border pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Detail file
              </h3>
              <dl className="grid grid-cols-[100px_1fr] gap-y-2 text-xs">
                <dt className="text-muted">Format</dt>
                <dd className="font-medium text-ink">{currentAsset.mime}</dd>

                <dt className="text-muted">Ukuran</dt>
                <dd className="font-medium text-ink tabular-nums">
                  {formatBytes(currentAsset.bytes)}
                </dd>

                {displayWidth && displayHeight ? (
                  <>
                    <dt className="text-muted">Dimensi</dt>
                    <dd className="font-medium text-ink tabular-nums">
                      {displayWidth} × {displayHeight} px
                    </dd>
                  </>
                ) : null}

                {displayDuration ? (
                  <>
                    <dt className="text-muted">Durasi</dt>
                    <dd className="font-medium text-ink tabular-nums">
                      {displayDuration}
                    </dd>
                  </>
                ) : null}

                <dt className="text-muted">Folder</dt>
                <dd className="inline-flex items-center gap-1 font-medium text-ink">
                  <FolderIcon className="h-3.5 w-3.5 text-muted" />
                  <span className="truncate">
                    {detail?.folder?.name ?? "Semua media"}
                  </span>
                </dd>

                <dt className="text-muted">Diunggah</dt>
                <dd className="font-medium text-ink tabular-nums">
                  {formatDateTimeInTimezone(
                    currentAsset.created_at,
                    workspace.timezone,
                  )}
                </dd>
              </dl>
            </div>

            {/* Production integration: where asset is used */}
            <div className="space-y-2.5 border-t border-border pt-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
                  <Link2Icon className="h-3.5 w-3.5" />
                  Digunakan di konten
                </h3>
                <span className="text-xs font-medium text-muted tabular-nums">
                  {detail?.usages.length ?? currentAsset.attached_count}
                </span>
              </div>

              {loadingDetail ? (
                <p className="text-xs text-muted">Memuat daftar konten...</p>
              ) : detailError ? (
                <p className="text-xs text-danger">{detailError}</p>
              ) : !detail || detail.usages.length === 0 ? (
                <p className="rounded-[8px] border border-border bg-canvas/60 px-3 py-2.5 text-xs text-muted">
                  Aset ini belum dilampirkan ke konten produksi atau storyboard mana pun.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {detail.usages.map((usage) => {
                    const stageLabel = CONTENT_STAGE_LABELS[usage.stage];
                    const href =
                      usage.usage_type === "storyboard"
                        ? `/app/${workspace.id}/scripts/${usage.content_id}`
                        : `/app/${workspace.id}/content/${usage.content_id}`;

                    return (
                      <li
                        key={`${usage.usage_type}-${usage.content_id}`}
                        className="flex items-start justify-between gap-2 rounded-[8px] border border-border bg-canvas/50 px-2.5 py-2"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <Link
                            href={href}
                            className="inline-flex max-w-full items-center gap-1 text-xs font-semibold text-ink hover:text-app-accent"
                          >
                            <span className="truncate">{usage.title}</span>
                            <ExternalLinkIcon className="h-3 w-3 shrink-0 text-muted" />
                          </Link>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-surface px-1.5 py-0.5 text-[11px] text-muted ring-1 ring-border">
                              {usage.usage_type === "storyboard"
                                ? "Storyboard"
                                : "Lampiran"}
                            </span>
                            {stageLabel ? (
                              <span className="text-[11px] text-muted">
                                {stageLabel}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        {canEdit && usage.usage_type === "attachment" ? (
                          <button
                            type="button"
                            disabled={detachingContentId === usage.content_id}
                            onClick={() =>
                              void handleDetachFromContent(
                                usage.content_id,
                                usage.title,
                              )
                            }
                            title="Lepas dari konten ini tanpa menghapus file dari pustaka"
                            className="inline-flex shrink-0 items-center gap-1 rounded-[6px] px-2 py-1 text-[11px] font-medium text-muted hover:bg-surface hover:text-danger cursor-pointer disabled:opacity-50"
                          >
                            <UnlinkIcon className="h-3 w-3" />
                            {detachingContentId === usage.content_id
                              ? "..."
                              : "Lepas"}
                          </button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Attach to another production content without duplicating stored file */}
              {canEdit && !isTrashed ? (
                <div className="space-y-2 pt-2">
                  <label
                    htmlFor="preview-attach-content"
                    className="block text-xs font-medium text-ink"
                  >
                    Lampirkan ke konten produksi
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      id="preview-attach-content"
                      value={selectedContentId}
                      onChange={(e) => setSelectedContentId(e.target.value)}
                      disabled={loadingContents || attaching || attachableContents.length === 0}
                      className="min-h-9 min-w-0 flex-1 rounded-[8px] border border-border bg-surface px-2.5 text-xs text-ink focus:border-app-accent disabled:opacity-60"
                    >
                      <option value="">
                        {loadingContents
                          ? "Memuat konten..."
                          : attachableContents.length === 0
                            ? "Semua konten aktif sudah terlampir"
                            : "Pilih konten..."}
                      </option>
                      {attachableContents.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={!selectedContentId || attaching}
                      onClick={() => void handleAttachToContent()}
                    >
                      {attaching ? "..." : "Lampirkan"}
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
