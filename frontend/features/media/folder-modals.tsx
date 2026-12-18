"use client";

import { useMemo, useState, type FormEvent } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import { InputField } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";
import {
  createMediaFolder,
  deleteMediaFolder,
  updateAsset,
  updateMediaFolder,
} from "@/lib/api/client";
import {
  ApiClientError,
  type AssetItem,
  type MediaFolderItem,
} from "@/lib/api/types";

import { buildFolderSelectOptions } from "./media-utils";

interface FolderFormModalProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  mode: "create" | "rename";
  folder?: MediaFolderItem | null;
  parentFolderId: string | null;
  folders: MediaFolderItem[];
  onSaved: (folder: MediaFolderItem) => void;
}

export function FolderFormModal({
  open,
  onClose,
  workspaceId,
  mode,
  folder,
  parentFolderId,
  folders,
  onSaved,
}: FolderFormModalProps) {
  const [name, setName] = useState(mode === "rename" ? folder?.name ?? "" : "");
  const [selectedParent, setSelectedParent] = useState<string>(
    mode === "rename" ? folder?.parent_id ?? "" : parentFolderId ?? "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parentOptions = useMemo(
    () => [
      { value: "", label: "Folder utama (Root)" },
      ...buildFolderSelectOptions(folders, mode === "rename" ? folder?.id : null),
    ],
    [folders, mode, folder?.id],
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Nama folder wajib diisi.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const saved =
        mode === "create"
          ? await createMediaFolder(workspaceId, {
              name: trimmed,
              parent_id: selectedParent || null,
            })
          : await updateMediaFolder(workspaceId, folder!.id, {
              name: trimmed,
              parent_id: selectedParent || null,
            });
      onSaved(saved);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal menyimpan folder media.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={mode === "create" ? "Buat folder baru" : "Ubah nama folder"}
      description={
        mode === "create"
          ? "Kelompokkan thumbnail, rekaman suara, dan klip video agar mudah ditemukan."
          : "Perbarui nama atau lokasi folder media ini."
      }
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <InputField
          id="media-folder-name"
          label="Nama folder"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Contoh: Thumbnail YouTube, B-Roll, Audio SFX"
          maxLength={120}
          autoFocus
          required
        />

        <SelectField
          id="media-folder-parent"
          label="Lokasi folder"
          value={selectedParent}
          onChange={(e) => setSelectedParent(e.target.value)}
          options={parentOptions}
          disabled={saving}
        />

        {error ? <AlertBanner tone="danger" message={error} /> : null}

        <div className="flex justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={saving}
            onClick={onClose}
          >
            Batal
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={saving}>
            {saving
              ? "Menyimpan..."
              : mode === "create"
                ? "Buat folder"
                : "Simpan perubahan"}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

interface DeleteFolderModalProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  folder: MediaFolderItem | null;
  onDeleted: (folderId: string) => void;
}

export function DeleteFolderModal({
  open,
  onClose,
  workspaceId,
  folder,
  onDeleted,
}: DeleteFolderModalProps) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async () => {
    if (!folder) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteMediaFolder(workspaceId, folder.id);
      onDeleted(folder.id);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal menghapus folder.",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => {
        if (!deleting) onClose();
      }}
      title="Hapus folder ini?"
      description={
        folder
          ? `Folder "${folder.name}" akan dihapus. File dan subfolder di dalamnya tetap aman dan akan dipindahkan ke folder induk.`
          : ""
      }
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        {error ? <AlertBanner tone="danger" message={error} /> : null}
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={deleting}
            onClick={onClose}
          >
            Batal
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={deleting}
            onClick={() => void handleConfirm()}
          >
            {deleting ? "Menghapus..." : "Hapus folder"}
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}

interface RenameAssetModalProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  asset: AssetItem | null;
  onRenamed: (asset: AssetItem) => void;
}

export function RenameAssetModal({
  open,
  onClose,
  workspaceId,
  asset,
  onRenamed,
}: RenameAssetModalProps) {
  const [filename, setFilename] = useState(asset?.filename ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!asset) return;
    const trimmed = filename.trim();
    if (!trimmed) {
      setError("Nama file tidak boleh kosong.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const updated = await updateAsset(workspaceId, asset.id, {
        filename: trimmed,
      });
      onRenamed(updated);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal mengubah nama file.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title="Ubah nama file"
      description="Nama baru akan diperbarui di seluruh lampiran produksi."
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <InputField
          id="rename-asset-input"
          label="Nama file"
          value={filename}
          onChange={(e) => setFilename(e.target.value)}
          maxLength={200}
          autoFocus
          required
        />
        {error ? <AlertBanner tone="danger" message={error} /> : null}
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={saving}
            onClick={onClose}
          >
            Batal
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={saving}>
            {saving ? "Menyimpan..." : "Simpan nama"}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

interface MoveAssetsModalProps {
  open: boolean;
  onClose: () => void;
  folders: MediaFolderItem[];
  count: number;
  initialFolderId: string | null;
  onConfirmMove: (targetFolderId: string | null) => Promise<void>;
}

export function MoveAssetsModal({
  open,
  onClose,
  folders,
  count,
  initialFolderId,
  onConfirmMove,
}: MoveAssetsModalProps) {
  const [targetFolderId, setTargetFolderId] = useState(initialFolderId ?? "");
  const [moving, setMoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const folderOptions = useMemo(
    () => [
      { value: "", label: "Semua media (Folder utama)" },
      ...buildFolderSelectOptions(folders),
    ],
    [folders],
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMoving(true);
    setError(null);
    try {
      await onConfirmMove(targetFolderId || null);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal memindahkan media.",
      );
    } finally {
      setMoving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => {
        if (!moving) onClose();
      }}
      title={count > 1 ? `Pindahkan ${count} media` : "Pindahkan media"}
      description="Pilih folder tujuan untuk menyimpan aset ini."
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <SelectField
          id="move-target-folder"
          label="Folder tujuan"
          value={targetFolderId}
          onChange={(e) => setTargetFolderId(e.target.value)}
          options={folderOptions}
          disabled={moving}
        />

        {error ? <AlertBanner tone="danger" message={error} /> : null}

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={moving}
            onClick={onClose}
          >
            Batal
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={moving}>
            {moving ? "Memindahkan..." : "Pindahkan"}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
