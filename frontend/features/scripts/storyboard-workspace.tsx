"use client";

import Link from "next/link";
import { useState, type DragEvent } from "react";

import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BookOpenIcon,
  ClockIcon,
  CopyIcon,
  FolderOpenIcon,
  GripVerticalIcon,
  ImageIcon,
  LayoutListIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  Volume2Icon,
  XIcon,
} from "@/components/ui/icons";
import { getAssetFileUrl } from "@/lib/api/client";
import type { AssetItem } from "@/lib/api/types";
import { formatBytes } from "@/lib/timezones";
import { formatDurationCompact } from "./script-templates";

export interface StoryboardSceneDraft {
  clientKey: string;
  title: string;
  narration: string;
  visual: string;
  sfxNotes: string;
  durationText: string;
  assetId: string | null;
}

interface StoryboardWorkspaceProps {
  workspaceId: string;
  canEdit: boolean;
  scenes: StoryboardSceneDraft[];
  assets: AssetItem[];
  fieldErrors: Record<string, string>;
  totalSeconds: number;
  onAddScene: () => void;
  onUpdateScene: (
    clientKey: string,
    patch: Partial<Omit<StoryboardSceneDraft, "clientKey">>,
  ) => void;
  onDuplicateScene: (index: number) => void;
  onRemoveScene: (clientKey: string) => void;
  onMoveScene: (fromIndex: number, toIndex: number) => void;
  onOpenTemplatePicker: () => void;
}

export function StoryboardWorkspace({
  workspaceId,
  canEdit,
  scenes,
  assets,
  fieldErrors,
  totalSeconds,
  onAddScene,
  onUpdateScene,
  onDuplicateScene,
  onRemoveScene,
  onMoveScene,
  onOpenTemplatePicker,
}: StoryboardWorkspaceProps) {
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [assetPickerSceneKey, setAssetPickerSceneKey] = useState<string | null>(
    null,
  );
  const [assetQuery, setAssetQuery] = useState("");
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});

  const assetById = new Map<string, AssetItem>();
  for (const asset of assets) {
    assetById.set(asset.id, asset);
  }

  const handleDragStart = (
    event: DragEvent<HTMLLIElement>,
    index: number,
  ) => {
    if (!canEdit) {
      event.preventDefault();
      return;
    }
    setDraggingIndex(index);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(index));
  };

  const handleDragOver = (
    event: DragEvent<HTMLLIElement>,
    index: number,
  ) => {
    if (!canEdit || draggingIndex === null) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (event: DragEvent<HTMLLIElement>, targetIndex: number) => {
    event.preventDefault();
    const sourceIndex = draggingIndex;
    setDraggingIndex(null);
    setDragOverIndex(null);
    if (sourceIndex === null || sourceIndex === targetIndex) return;
    onMoveScene(sourceIndex, targetIndex);
  };

  const filteredAssets = assets.filter((asset) => {
    const q = assetQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      asset.filename.toLowerCase().includes(q) ||
      asset.mime.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      {/* Storyboard summary bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border bg-surface px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink tabular-nums">
            <LayoutListIcon className="h-4 w-4 text-muted" />
            <span>{scenes.length} scene</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-ink tabular-nums">
            <ClockIcon className="h-4 w-4 text-muted" />
            <span>
              Total durasi storyboard:{" "}
              <span className="text-app-accent">
                {formatDurationCompact(totalSeconds)}
              </span>
            </span>
          </span>
          {canEdit && scenes.length > 1 ? (
            <span className="hidden sm:inline">
              Seret kartu atau pakai tombol Naik/Turun untuk mengatur urutan.
            </span>
          ) : null}
        </div>

        {canEdit ? (
          <div className="flex flex-wrap items-center gap-2">
            {scenes.length === 0 ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onOpenTemplatePicker}
              >
                <BookOpenIcon className="h-3.5 w-3.5" />
                <span>Isi dari template</span>
              </Button>
            ) : null}
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={scenes.length >= 100}
              onClick={onAddScene}
            >
              <PlusIcon className="h-4 w-4" />
              <span>Tambah scene</span>
            </Button>
          </div>
        ) : null}
      </div>

      {/* Scenes list */}
      {scenes.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[12px] border border-border bg-surface px-6 py-10 text-center">
          <LayoutListIcon className="h-6 w-6 text-muted" />
          <p className="mt-2.5 text-sm font-semibold text-ink">
            Storyboard belum memiliki scene
          </p>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-muted">
            Pecah naskah menjadi adegan berurutan lengkap dengan arahan visual, narasi, catatan SFX, estimasi durasi, dan aset media terkait.
          </p>
          {canEdit ? (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={onAddScene}
              >
                <PlusIcon className="h-4 w-4" />
                <span>Tambah scene pertama</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onOpenTemplatePicker}
              >
                <BookOpenIcon className="h-3.5 w-3.5" />
                <span>Gunakan template</span>
              </Button>
            </div>
          ) : null}
        </div>
      ) : (
        <ol className="space-y-3">
          {scenes.map((scene, index) => {
            const linkedAsset = scene.assetId
              ? assetById.get(scene.assetId) ?? null
              : null;
            const isImageAsset =
              linkedAsset !== null &&
              linkedAsset.mime.startsWith("image/") &&
              !brokenThumbs[linkedAsset.id];
            const isDragging = draggingIndex === index;
            const isDropTarget =
              dragOverIndex === index &&
              draggingIndex !== null &&
              draggingIndex !== index;

            return (
              <li
                key={scene.clientKey}
                draggable={canEdit}
                onDragStart={(e) => handleDragStart(e, index)}
                onDragOver={(e) => handleDragOver(e, index)}
                onDragLeave={() => {
                  if (dragOverIndex === index) setDragOverIndex(null);
                }}
                onDrop={(e) => handleDrop(e, index)}
                onDragEnd={() => {
                  setDraggingIndex(null);
                  setDragOverIndex(null);
                }}
                className={`rounded-[12px] border bg-surface transition-all ${
                  isDropTarget
                    ? "border-app-accent ring-2 ring-app-accent/25"
                    : "border-border"
                } ${isDragging ? "opacity-45" : ""}`}
              >
                {/* Scene header row */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-canvas/50 px-4 py-2.5">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    {canEdit ? (
                      <span
                        title="Seret untuk ubah urutan scene"
                        className="cursor-grab text-muted/60 hover:text-ink active:cursor-grabbing"
                      >
                        <GripVerticalIcon className="h-4 w-4" />
                      </span>
                    ) : null}
                    <span className="inline-flex h-6 min-w-7 shrink-0 items-center justify-center rounded-[6px] bg-ink px-1.5 text-[11px] font-semibold text-white tabular-nums">
                      #{index + 1}
                    </span>
                    <input
                      type="text"
                      maxLength={160}
                      disabled={!canEdit}
                      value={scene.title}
                      onChange={(e) =>
                        onUpdateScene(scene.clientKey, {
                          title: e.target.value,
                        })
                      }
                      aria-label={`Judul Scene ${index + 1}`}
                      placeholder={`Judul Scene ${index + 1} (mis. Hook Visual)`}
                      className="min-w-0 flex-1 rounded-[6px] border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-ink placeholder:font-normal placeholder:text-muted/70 hover:border-border focus:border-app-accent focus:bg-surface focus:outline-none disabled:text-muted"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {/* Duration inline field */}
                    <div className="inline-flex items-center rounded-[7px] border border-border bg-surface px-2">
                      <ClockIcon className="h-3.5 w-3.5 text-muted" />
                      <label
                        className="sr-only"
                        htmlFor={`sb-dur-${scene.clientKey}`}
                      >
                        Estimasi durasi Scene {index + 1} dalam detik
                      </label>
                      <input
                        id={`sb-dur-${scene.clientKey}`}
                        type="number"
                        min={0}
                        max={36000}
                        step={1}
                        disabled={!canEdit}
                        value={scene.durationText}
                        onChange={(e) =>
                          onUpdateScene(scene.clientKey, {
                            durationText: e.target.value,
                          })
                        }
                        placeholder="0"
                        className="h-7 w-14 bg-transparent px-1.5 text-right text-xs font-medium text-ink tabular-nums focus:outline-none"
                      />
                      <span className="text-[11px] text-muted">dtk</span>
                    </div>

                    {canEdit ? (
                      <>
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => onMoveScene(index, index - 1)}
                          title="Pindahkan ke atas"
                          aria-label={`Naikkan Scene ${index + 1}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] border border-border bg-surface text-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowUpIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === scenes.length - 1}
                          onClick={() => onMoveScene(index, index + 1)}
                          title="Pindahkan ke bawah"
                          aria-label={`Turunkan Scene ${index + 1}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] border border-border bg-surface text-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowDownIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={scenes.length >= 100}
                          onClick={() => onDuplicateScene(index)}
                          title="Duplikat scene"
                          aria-label={`Duplikat Scene ${index + 1}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] border border-border bg-surface text-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-40 cursor-pointer"
                        >
                          <CopyIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveScene(scene.clientKey)}
                          title="Hapus scene"
                          aria-label={`Hapus Scene ${index + 1}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] border border-border bg-surface text-muted transition-colors hover:border-danger/30 hover:bg-danger/10 hover:text-danger cursor-pointer"
                        >
                          <Trash2Icon className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>

                {/* Scene body fields */}
                <div className="space-y-3.5 p-4">
                  {fieldErrors[`scenes.${index}.duration_seconds`] ? (
                    <p role="alert" className="text-xs font-medium text-danger">
                      {fieldErrors[`scenes.${index}.duration_seconds`]}
                    </p>
                  ) : null}

                  <div className="grid gap-3.5 md:grid-cols-2">
                    <div className="space-y-1">
                      <label
                        htmlFor={`sb-visual-${scene.clientKey}`}
                        className="block text-xs font-medium text-muted"
                      >
                        Deskripsi visual / arahan kamera
                      </label>
                      <textarea
                        id={`sb-visual-${scene.clientKey}`}
                        rows={3}
                        maxLength={5000}
                        disabled={!canEdit}
                        value={scene.visual}
                        onChange={(e) =>
                          onUpdateScene(scene.clientKey, {
                            visual: e.target.value,
                          })
                        }
                        placeholder="Pose stickman, komposisi frame, teks di layar, atau potongan B-roll..."
                        className="w-full resize-y rounded-[8px] border border-border bg-canvas/35 px-3 py-2 text-sm leading-relaxed text-ink placeholder:text-muted/65 focus:border-app-accent focus:bg-surface focus:outline-none disabled:text-muted"
                      />
                      {fieldErrors[`scenes.${index}.visual`] ? (
                        <p role="alert" className="text-xs font-medium text-danger">
                          {fieldErrors[`scenes.${index}.visual`]}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={`sb-narration-${scene.clientKey}`}
                        className="block text-xs font-medium text-muted"
                      >
                        Narasi / dialog
                      </label>
                      <textarea
                        id={`sb-narration-${scene.clientKey}`}
                        rows={3}
                        maxLength={5000}
                        disabled={!canEdit}
                        value={scene.narration}
                        onChange={(e) =>
                          onUpdateScene(scene.clientKey, {
                            narration: e.target.value,
                          })
                        }
                        placeholder="Kalimat voice-over atau dialog yang diucapkan pada scene ini..."
                        className="w-full resize-y rounded-[8px] border border-border bg-canvas/35 px-3 py-2 text-sm leading-relaxed text-ink placeholder:text-muted/65 focus:border-app-accent focus:bg-surface focus:outline-none disabled:text-muted"
                      />
                      {fieldErrors[`scenes.${index}.narration`] ? (
                        <p role="alert" className="text-xs font-medium text-danger">
                          {fieldErrors[`scenes.${index}.narration`]}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {/* SFX Notes + Related Media Asset row */}
                  <div className="grid gap-3.5 border-t border-border/70 pt-3 md:grid-cols-2 md:items-start">
                    <div className="space-y-1">
                      <label
                        htmlFor={`sb-sfx-${scene.clientKey}`}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted"
                      >
                        <Volume2Icon className="h-3.5 w-3.5" />
                        <span>Catatan efek suara / musik (SFX)</span>
                      </label>
                      <input
                        id={`sb-sfx-${scene.clientKey}`}
                        type="text"
                        maxLength={1000}
                        disabled={!canEdit}
                        value={scene.sfxNotes}
                        onChange={(e) =>
                          onUpdateScene(scene.clientKey, {
                            sfxNotes: e.target.value,
                          })
                        }
                        placeholder="Mis. whoosh masuk, pop teks, BGM lofi -18dB..."
                        className="h-9 w-full rounded-[8px] border border-border bg-canvas/35 px-3 text-xs text-ink placeholder:text-muted/65 focus:border-app-accent focus:bg-surface focus:outline-none disabled:text-muted"
                      />
                      {fieldErrors[`scenes.${index}.sfx_notes`] ? (
                        <p role="alert" className="text-xs font-medium text-danger">
                          {fieldErrors[`scenes.${index}.sfx_notes`]}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span>Aset media terkait (opsional)</span>
                      </span>

                      {linkedAsset ? (
                        <div className="flex items-center justify-between gap-2 rounded-[8px] border border-border bg-canvas/45 px-2.5 py-1.5">
                          <div className="flex min-w-0 items-center gap-2">
                            {isImageAsset ? (
                              <div className="h-8 w-10 shrink-0 overflow-hidden rounded-[5px] border border-border bg-surface">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={getAssetFileUrl(
                                    workspaceId,
                                    linkedAsset.id,
                                  )}
                                  alt={linkedAsset.filename}
                                  loading="lazy"
                                  onError={() =>
                                    setBrokenThumbs((prev) => ({
                                      ...prev,
                                      [linkedAsset.id]: true,
                                    }))
                                  }
                                  className="h-full w-full object-cover"
                                />
                              </div>
                            ) : (
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] border border-border bg-surface text-muted">
                                <FolderOpenIcon className="h-4 w-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-ink">
                                {linkedAsset.filename}
                              </p>
                              <p className="text-[10px] text-muted">
                                {formatBytes(linkedAsset.bytes)}
                              </p>
                            </div>
                          </div>

                          {canEdit ? (
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setAssetQuery("");
                                  setAssetPickerSceneKey(scene.clientKey);
                                }}
                                className="rounded px-2 py-1 text-[11px] font-medium text-app-accent hover:bg-app-accent/10 cursor-pointer"
                              >
                                Ganti
                              </button>
                              <button
                                type="button"
                                aria-label="Lepas aset media dari scene"
                                onClick={() =>
                                  onUpdateScene(scene.clientKey, {
                                    assetId: null,
                                  })
                                }
                                className="inline-flex h-6 w-6 items-center justify-center rounded text-muted hover:bg-surface hover:text-danger cursor-pointer"
                              >
                                <XIcon className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : null}
                        </div>
                      ) : canEdit ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAssetQuery("");
                            setAssetPickerSceneKey(scene.clientKey);
                          }}
                          className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[8px] border border-dashed border-border bg-canvas/35 px-3 text-xs font-medium text-muted transition-colors hover:border-app-accent/50 hover:text-app-accent cursor-pointer"
                        >
                          <FolderOpenIcon className="h-3.5 w-3.5" />
                          <span>Pilih dari Pustaka Media</span>
                        </button>
                      ) : (
                        <p className="py-2 text-xs text-muted">
                          Tidak ada aset terpasang.
                        </p>
                      )}

                      {fieldErrors[`scenes.${index}.asset_id`] ? (
                        <p role="alert" className="text-xs font-medium text-danger">
                          {fieldErrors[`scenes.${index}.asset_id`]}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {canEdit && scenes.length > 0 && scenes.length < 100 ? (
        <div className="flex justify-center pt-1">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onAddScene}
          >
            <PlusIcon className="h-4 w-4" />
            <span>Tambah scene baru</span>
          </Button>
        </div>
      ) : null}

      {/* Workspace Media Asset Picker Dialog */}
      <ModalDialog
        open={Boolean(assetPickerSceneKey)}
        onClose={() => setAssetPickerSceneKey(null)}
        title="Pilih Aset Media untuk Scene"
        description="Tautkan referensi gambar, audio, atau klip dari Pustaka Media workspace ini."
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-3">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={assetQuery}
              onChange={(e) => setAssetQuery(e.target.value)}
              placeholder="Cari nama file media..."
              className="h-9 w-full rounded-[8px] border border-border bg-surface pr-3 pl-9 text-sm text-ink placeholder:text-muted/70 focus:border-app-accent focus:outline-none"
            />
          </div>

          {filteredAssets.length === 0 ? (
            <div className="rounded-[9px] border border-border bg-canvas/60 px-4 py-6 text-center">
              <p className="text-sm font-medium text-ink">
                {assets.length === 0
                  ? "Pustaka Media masih kosong"
                  : "Tidak ada aset yang cocok"}
              </p>
              <p className="mt-1 text-xs text-muted">
                Unggah gambar, audio, atau video di Pustaka Media untuk menautkannya ke scene storyboard.
              </p>
              <Link
                href={`/app/${workspaceId}/media`}
                onClick={() => setAssetPickerSceneKey(null)}
                className="mt-3 inline-flex h-8 items-center rounded-[8px] border border-border bg-surface px-3 text-xs font-medium text-ink hover:bg-canvas"
              >
                Buka Pustaka Media
              </Link>
            </div>
          ) : (
            <ul className="max-h-[320px] divide-y divide-border overflow-y-auto rounded-[9px] border border-border bg-surface">
              {filteredAssets.map((asset) => {
                const isImage =
                  asset.mime.startsWith("image/") && !brokenThumbs[asset.id];
                return (
                  <li key={asset.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (assetPickerSceneKey) {
                          onUpdateScene(assetPickerSceneKey, {
                            assetId: asset.id,
                          });
                        }
                        setAssetPickerSceneKey(null);
                      }}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-canvas/70 cursor-pointer"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {isImage ? (
                          <div className="h-9 w-12 shrink-0 overflow-hidden rounded-[6px] border border-border bg-canvas">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={getAssetFileUrl(workspaceId, asset.id)}
                              alt={asset.filename}
                              loading="lazy"
                              onError={() =>
                                setBrokenThumbs((prev) => ({
                                  ...prev,
                                  [asset.id]: true,
                                }))
                              }
                              className="h-full w-full object-cover"
                            />
                          </div>
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-border bg-canvas text-muted">
                            <FolderOpenIcon className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-ink">
                            {asset.filename}
                          </p>
                          <p className="text-[11px] text-muted">
                            {asset.mime} · {formatBytes(asset.bytes)}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 text-xs font-medium text-app-accent">
                        Pilih
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </ModalDialog>
    </div>
  );
}
