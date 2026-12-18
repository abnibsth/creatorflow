"use client";

import { useEffect, useState, type DragEvent } from "react";

import {
  CheckIcon,
  DownloadIcon,
  EyeIcon,
  FilmIcon,
  FolderIcon,
  FolderInputIcon,
  ImageIcon,
  Link2Icon,
  MoreHorizontalIcon,
  MusicIcon,
  PenLineIcon,
  PlayIcon,
  RotateCcwIcon,
  StarIcon,
  Trash2Icon,
} from "@/components/ui/icons";
import { getAssetFileUrl } from "@/lib/api/client";
import type { AssetItem, MediaFolderItem } from "@/lib/api/types";
import { formatDateTimeInTimezone } from "@/lib/production-meta";
import { formatBytes } from "@/lib/timezones";

import {
  ASSET_KIND_LABELS,
  formatMediaDuration,
  getFileExtensionLabel,
} from "./media-utils";

interface MediaCollectionProps {
  workspaceId: string;
  timezone: string;
  items: AssetItem[];
  foldersById: Map<string, MediaFolderItem>;
  showFolderBadge: boolean;
  isTrashScope: boolean;
  canEdit: boolean;
  selectedIds: Set<string>;
  onToggleSelect: (assetId: string) => void;
  onToggleSelectAll: () => void;
  onPreview: (asset: AssetItem) => void;
  onRename: (asset: AssetItem) => void;
  onMove: (asset: AssetItem) => void;
  onToggleFavorite: (asset: AssetItem) => void;
  onTrash: (asset: AssetItem) => void;
  onRestore: (asset: AssetItem) => void;
  onPermanentDelete: (asset: AssetItem) => void;
}

function AssetThumbnail({
  workspaceId,
  asset,
  compact = false,
}: {
  workspaceId: string;
  asset: AssetItem;
  compact?: boolean;
}) {
  const [errored, setErrored] = useState(false);
  const fileUrl = getAssetFileUrl(workspaceId, asset.id, false);
  const ext = getFileExtensionLabel(asset.filename, asset.mime);
  const duration = formatMediaDuration(asset.duration_seconds);

  if (compact) {
    return (
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[7px] border border-border bg-canvas text-muted">
        {asset.kind === "image" && !errored ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={fileUrl}
            alt={asset.filename}
            loading="lazy"
            decoding="async"
            onError={() => setErrored(true)}
            className="h-full w-full object-cover"
          />
        ) : asset.kind === "video" && !errored ? (
          <video
            src={fileUrl}
            preload="metadata"
            muted
            playsInline
            onError={() => setErrored(true)}
            className="h-full w-full object-cover"
          />
        ) : asset.kind === "audio" ? (
          <MusicIcon className="h-4 w-4 text-muted" />
        ) : asset.kind === "video" ? (
          <FilmIcon className="h-4 w-4 text-muted" />
        ) : (
          <ImageIcon className="h-4 w-4 text-muted" />
        )}
      </div>
    );
  }

  return (
    <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-border/70 bg-canvas">
      {asset.kind === "image" && !errored ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={fileUrl}
          alt={asset.filename}
          loading="lazy"
          decoding="async"
          onError={() => setErrored(true)}
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
        />
      ) : asset.kind === "video" && !errored ? (
        <div className="relative h-full w-full bg-[#141719]">
          <video
            src={fileUrl}
            preload="metadata"
            muted
            playsInline
            onError={() => setErrored(true)}
            className="h-full w-full object-cover opacity-95"
          />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-ink/10 transition-colors group-hover:bg-ink/25">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface/90 text-ink shadow-xs">
              <PlayIcon className="h-3.5 w-3.5 translate-x-0.5" />
            </span>
          </div>
        </div>
      ) : asset.kind === "audio" ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-canvas px-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-border bg-surface text-ink">
            <MusicIcon className="h-[18px] w-[18px]" />
          </div>
          <span className="rounded-[5px] border border-border bg-surface px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-muted">
            {ext}
          </span>
        </div>
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-canvas px-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-border bg-surface text-muted">
            {asset.kind === "video" ? (
              <FilmIcon className="h-[18px] w-[18px]" />
            ) : (
              <ImageIcon className="h-[18px] w-[18px]" />
            )}
          </div>
          <span className="rounded-[5px] border border-border bg-surface px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-muted">
            {ext}
          </span>
        </div>
      )}

      {duration ? (
        <span className="pointer-events-none absolute right-2 bottom-2 rounded-[5px] bg-ink/80 px-1.5 py-0.5 text-[11px] font-medium text-white tabular-nums">
          {duration}
        </span>
      ) : null}
    </div>
  );
}

function AssetContextMenu({
  workspaceId,
  asset,
  isTrashScope,
  canEdit,
  open,
  onToggle,
  onClose,
  onPreview,
  onRename,
  onMove,
  onToggleFavorite,
  onTrash,
  onRestore,
  onPermanentDelete,
}: {
  workspaceId: string;
  asset: AssetItem;
  isTrashScope: boolean;
  canEdit: boolean;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onPreview: () => void;
  onRename: () => void;
  onMove: () => void;
  onToggleFavorite: () => void;
  onTrash: () => void;
  onRestore: () => void;
  onPermanentDelete: () => void;
}) {
  const downloadUrl = getAssetFileUrl(workspaceId, asset.id, true);

  return (
    <div className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        aria-label={`Menu aksi untuk ${asset.filename}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={onToggle}
        className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] text-muted transition-colors hover:bg-canvas hover:text-ink cursor-pointer"
      >
        <MoreHorizontalIcon className="h-4 w-4" />
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute right-0 bottom-8 z-30 w-48 rounded-[10px] border border-border bg-surface p-1 shadow-[0_10px_28px_rgba(20,23,25,0.14)]"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onPreview();
            }}
            className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-xs font-medium text-ink hover:bg-canvas cursor-pointer"
          >
            <EyeIcon className="h-3.5 w-3.5 text-muted" />
            Pratinjau & detail
          </button>

          <a
            role="menuitem"
            href={downloadUrl}
            download={asset.filename}
            onClick={onClose}
            className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-xs font-medium text-ink hover:bg-canvas"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-muted" />
            Unduh file
          </a>

          {canEdit && !isTrashScope ? (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onClose();
                  onRename();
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
                  onClose();
                  onMove();
                }}
                className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-xs font-medium text-ink hover:bg-canvas cursor-pointer"
              >
                <FolderInputIcon className="h-3.5 w-3.5 text-muted" />
                Pindahkan ke folder
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onClose();
                  onToggleFavorite();
                }}
                className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-xs font-medium text-ink hover:bg-canvas cursor-pointer"
              >
                <StarIcon
                  filled={Boolean(asset.is_favorite)}
                  className={`h-3.5 w-3.5 ${
                    asset.is_favorite ? "text-warning" : "text-muted"
                  }`}
                />
                {asset.is_favorite ? "Hapus dari favorit" : "Tambah ke favorit"}
              </button>

              <div className="my-1 border-t border-border" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onClose();
                  onTrash();
                }}
                className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-xs font-medium text-danger hover:bg-danger/5 cursor-pointer"
              >
                <Trash2Icon className="h-3.5 w-3.5" />
                Pindah ke sampah
              </button>
            </>
          ) : null}

          {canEdit && isTrashScope ? (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onClose();
                  onRestore();
                }}
                className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-xs font-medium text-ink hover:bg-canvas cursor-pointer"
              >
                <RotateCcwIcon className="h-3.5 w-3.5 text-muted" />
                Pulihkan
              </button>

              <div className="my-1 border-t border-border" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onClose();
                  onPermanentDelete();
                }}
                className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-xs font-medium text-danger hover:bg-danger/5 cursor-pointer"
              >
                <Trash2Icon className="h-3.5 w-3.5" />
                Hapus permanen
              </button>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function MediaGrid({
  workspaceId,
  items,
  foldersById,
  showFolderBadge,
  isTrashScope,
  canEdit,
  selectedIds,
  onToggleSelect,
  onPreview,
  onRename,
  onMove,
  onToggleFavorite,
  onTrash,
  onRestore,
  onPermanentDelete,
}: MediaCollectionProps) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const selectionActive = selectedIds.size > 0;

  useEffect(() => {
    if (!openMenuId) return;
    const close = () => setOpenMenuId(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [openMenuId]);

  const handleCardDragStart = (
    event: DragEvent<HTMLLIElement>,
    assetId: string,
  ) => {
    if (!canEdit || isTrashScope) return;
    event.dataTransfer.setData("application/x-creatorflow-asset-id", assetId);
    event.dataTransfer.effectAllowed = "move";
  };

  return (
    <ul className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {items.map((asset) => {
        const selected = selectedIds.has(asset.id);
        const folderName =
          showFolderBadge && asset.folder_id
            ? foldersById.get(asset.folder_id)?.name ?? null
            : null;
        const ext = getFileExtensionLabel(asset.filename, asset.mime);

        return (
          <li
            key={asset.id}
            draggable={canEdit && !isTrashScope}
            onDragStart={(e) => handleCardDragStart(e, asset.id)}
            className={`group relative flex flex-col rounded-[10px] border bg-surface transition-colors ${
              selected
                ? "border-app-accent ring-1 ring-app-accent/25"
                : "border-border hover:border-ink/25"
            }`}
          >
            {/* Interactive media preview area */}
            <div className="relative overflow-hidden rounded-t-[9px]">
              <button
                type="button"
                onClick={() => onPreview(asset)}
                className="block w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-app-accent"
                aria-label={`Buka pratinjau ${asset.filename}`}
              >
                <AssetThumbnail workspaceId={workspaceId} asset={asset} />
              </button>

              {/* Multi-select checkbox */}
              {canEdit ? (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={selected}
                  aria-label={`Pilih ${asset.filename}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSelect(asset.id);
                  }}
                  className={`absolute top-2 left-2 flex h-6 w-6 items-center justify-center rounded-[6px] border transition-opacity cursor-pointer ${
                    selected
                      ? "border-app-accent bg-app-accent text-white opacity-100"
                      : selectionActive
                        ? "border-border bg-surface/95 text-transparent opacity-100 hover:border-app-accent"
                        : "border-border bg-surface/90 text-transparent opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:border-app-accent"
                  }`}
                >
                  <CheckIcon className="h-3.5 w-3.5" strokeWidth={2.5} />
                </button>
              ) : null}

              {/* Favorite star button */}
              {canEdit && !isTrashScope ? (
                <button
                  type="button"
                  aria-label={
                    asset.is_favorite
                      ? `Hapus ${asset.filename} dari favorit`
                      : `Tandai ${asset.filename} sebagai favorit`
                  }
                  aria-pressed={Boolean(asset.is_favorite)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavorite(asset);
                  }}
                  className={`absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-[7px] border transition-opacity cursor-pointer ${
                    asset.is_favorite
                      ? "border-warning/40 bg-surface/95 text-warning opacity-100"
                      : "border-border bg-surface/90 text-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-ink"
                  }`}
                >
                  <StarIcon
                    filled={Boolean(asset.is_favorite)}
                    className="h-3.5 w-3.5"
                  />
                </button>
              ) : null}
            </div>

            {/* Compact metadata footer */}
            <div className="flex flex-1 flex-col justify-between gap-1.5 px-3 py-2.5">
              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => onPreview(asset)}
                  title={asset.filename}
                  className="min-w-0 flex-1 truncate text-left text-[13px] font-medium text-ink hover:text-app-accent cursor-pointer"
                >
                  {asset.filename}
                </button>

                <AssetContextMenu
                  workspaceId={workspaceId}
                  asset={asset}
                  isTrashScope={isTrashScope}
                  canEdit={canEdit}
                  open={openMenuId === asset.id}
                  onToggle={() =>
                    setOpenMenuId((prev) => (prev === asset.id ? null : asset.id))
                  }
                  onClose={() => setOpenMenuId(null)}
                  onPreview={() => onPreview(asset)}
                  onRename={() => onRename(asset)}
                  onMove={() => onMove(asset)}
                  onToggleFavorite={() => onToggleFavorite(asset)}
                  onTrash={() => onTrash(asset)}
                  onRestore={() => onRestore(asset)}
                  onPermanentDelete={() => onPermanentDelete(asset)}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11.5px] text-muted tabular-nums">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span>{formatBytes(asset.bytes)}</span>
                  {asset.attached_count > 0 ? (
                    <span
                      className="inline-flex items-center gap-0.5 text-app-accent"
                      title={`Digunakan di ${asset.attached_count} konten`}
                    >
                      · <Link2Icon className="h-3 w-3" />
                      {asset.attached_count}
                    </span>
                  ) : null}
                </div>
                <span className="text-[10.5px] font-medium uppercase text-muted/90">
                  {ext}
                </span>
              </div>

              {folderName ? (
                <div className="inline-flex max-w-full items-center gap-1 text-[11px] text-muted">
                  <FolderIcon className="h-3 w-3 shrink-0" />
                  <span className="truncate">{folderName}</span>
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function MediaTable({
  workspaceId,
  timezone,
  items,
  foldersById,
  showFolderBadge,
  isTrashScope,
  canEdit,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onPreview,
  onRename,
  onMove,
  onToggleFavorite,
  onTrash,
  onRestore,
  onPermanentDelete,
}: MediaCollectionProps) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const allSelected =
    items.length > 0 && items.every((item) => selectedIds.has(item.id));

  useEffect(() => {
    if (!openMenuId) return;
    const close = () => setOpenMenuId(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [openMenuId]);

  return (
    <div className="overflow-x-auto rounded-[10px] border border-border bg-surface">
      <table className="w-full min-w-[680px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-border bg-canvas/80 text-xs font-medium text-muted">
            {canEdit ? (
              <th className="w-10 px-3 py-2.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={allSelected}
                  aria-label="Pilih semua media di halaman ini"
                  onClick={onToggleSelectAll}
                  className={`flex h-4.5 w-4.5 items-center justify-center rounded-[5px] border cursor-pointer ${
                    allSelected
                      ? "border-app-accent bg-app-accent text-white"
                      : "border-border bg-surface text-transparent hover:border-app-accent"
                  }`}
                >
                  <CheckIcon className="h-3 w-3" strokeWidth={2.5} />
                </button>
              </th>
            ) : null}
            <th className="px-3 py-2.5">Nama file</th>
            <th className="px-3 py-2.5">Tipe</th>
            <th className="px-3 py-2.5">Ukuran</th>
            <th className="px-3 py-2.5">Digunakan</th>
            <th className="px-3 py-2.5">Diunggah</th>
            <th className="w-24 px-3 py-2.5 text-right">Aksi</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/80">
          {items.map((asset) => {
            const selected = selectedIds.has(asset.id);
            const duration = formatMediaDuration(asset.duration_seconds);
            const folderName =
              showFolderBadge && asset.folder_id
                ? foldersById.get(asset.folder_id)?.name ?? null
                : null;

            return (
              <tr
                key={asset.id}
                className={`transition-colors ${
                  selected ? "bg-app-accent/[0.04]" : "hover:bg-canvas/60"
                }`}
              >
                {canEdit ? (
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={selected}
                      aria-label={`Pilih ${asset.filename}`}
                      onClick={() => onToggleSelect(asset.id)}
                      className={`flex h-4.5 w-4.5 items-center justify-center rounded-[5px] border cursor-pointer ${
                        selected
                          ? "border-app-accent bg-app-accent text-white"
                          : "border-border bg-surface text-transparent hover:border-app-accent"
                      }`}
                    >
                      <CheckIcon className="h-3 w-3" strokeWidth={2.5} />
                    </button>
                  </td>
                ) : null}

                <td className="px-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onPreview(asset)}
                      className="shrink-0 cursor-pointer"
                      aria-label={`Pratinjau ${asset.filename}`}
                    >
                      <AssetThumbnail
                        workspaceId={workspaceId}
                        asset={asset}
                        compact
                      />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onPreview(asset)}
                          title={asset.filename}
                          className="max-w-[280px] truncate text-left text-sm font-medium text-ink hover:text-app-accent cursor-pointer"
                        >
                          {asset.filename}
                        </button>
                        {canEdit && !isTrashScope ? (
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(asset)}
                            aria-label={
                              asset.is_favorite
                                ? "Hapus dari favorit"
                                : "Tambah ke favorit"
                            }
                            className={`inline-flex shrink-0 cursor-pointer ${
                              asset.is_favorite
                                ? "text-warning"
                                : "text-muted/40 hover:text-muted"
                            }`}
                          >
                            <StarIcon
                              filled={Boolean(asset.is_favorite)}
                              className="h-3.5 w-3.5"
                            />
                          </button>
                        ) : null}
                      </div>
                      {folderName ? (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-muted">
                          <FolderIcon className="h-3 w-3" />
                          {folderName}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </td>

                <td className="px-3 py-2.5 text-xs text-muted whitespace-nowrap">
                  <span>
                    {ASSET_KIND_LABELS[asset.kind] ?? asset.mime} ·{" "}
                    {getFileExtensionLabel(asset.filename, asset.mime)}
                  </span>
                  {duration ? (
                    <span className="ml-1.5 tabular-nums text-ink">
                      ({duration})
                    </span>
                  ) : null}
                </td>

                <td className="px-3 py-2.5 text-xs text-muted tabular-nums whitespace-nowrap">
                  {formatBytes(asset.bytes)}
                </td>

                <td className="px-3 py-2.5 text-xs text-muted tabular-nums whitespace-nowrap">
                  {asset.attached_count > 0 ? (
                    <span className="inline-flex items-center gap-1 font-medium text-app-accent">
                      <Link2Icon className="h-3 w-3" />
                      {asset.attached_count} konten
                    </span>
                  ) : (
                    "—"
                  )}
                </td>

                <td className="px-3 py-2.5 text-xs text-muted tabular-nums whitespace-nowrap">
                  {formatDateTimeInTimezone(asset.created_at, timezone)}
                </td>

                <td className="px-3 py-2.5 text-right">
                  <div className="inline-flex items-center justify-end gap-1">
                    <a
                      href={getAssetFileUrl(workspaceId, asset.id, true)}
                      download={asset.filename}
                      aria-label={`Unduh ${asset.filename}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] text-muted hover:bg-canvas hover:text-ink"
                    >
                      <DownloadIcon className="h-3.5 w-3.5" />
                    </a>
                    <AssetContextMenu
                      workspaceId={workspaceId}
                      asset={asset}
                      isTrashScope={isTrashScope}
                      canEdit={canEdit}
                      open={openMenuId === asset.id}
                      onToggle={() =>
                        setOpenMenuId((prev) =>
                          prev === asset.id ? null : asset.id,
                        )
                      }
                      onClose={() => setOpenMenuId(null)}
                      onPreview={() => onPreview(asset)}
                      onRename={() => onRename(asset)}
                      onMove={() => onMove(asset)}
                      onToggleFavorite={() => onToggleFavorite(asset)}
                      onTrash={() => onTrash(asset)}
                      onRestore={() => onRestore(asset)}
                      onPermanentDelete={() => onPermanentDelete(asset)}
                    />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
