"use client";

import { useState, type FormEvent } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import { InputField } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";
import { TextareaField } from "@/components/ui/textarea";
import { createIdea } from "@/lib/api/client";
import {
  ApiClientError,
  type ContentFormat,
  type IdeaCategory,
  type IdeaItem,
  type IdeaPlatform,
  type IdeaPriority,
} from "@/lib/api/types";
import {
  CONTENT_FORMAT_OPTIONS,
  IDEA_CATEGORY_OPTIONS,
  IDEA_PLATFORM_OPTIONS,
  IDEA_PRIORITY_OPTIONS,
  parseTagInput,
} from "@/lib/production-meta";

interface IdeaCreateModalProps {
  open: boolean;
  workspaceId: string;
  onClose: () => void;
  onCreated: (idea: IdeaItem) => void;
}

function IdeaCreateModalForm({
  workspaceId,
  onClose,
  onCreated,
}: Omit<IdeaCreateModalProps, "open">) {
  const [title, setTitle] = useState("");
  const [hook, setHook] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<IdeaCategory>("umum");
  const [platform, setPlatform] = useState<IdeaPlatform>("tiktok");
  const [format, setFormat] = useState<ContentFormat>("short_video");
  const [priority, setPriority] = useState<IdeaPriority>("medium");
  const [estimatedDuration, setEstimatedDuration] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [referenceUrl, setReferenceUrl] = useState("");
  const [notes, setNotes] = useState("");

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBannerError(null);

    const nextErrors: Record<string, string> = {};
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      nextErrors.title = "Judul ide wajib diisi.";
    } else if (trimmedTitle.length > 160) {
      nextErrors.title = "Judul ide maksimal 160 karakter.";
    }

    if (hook.trim().length > 500) {
      nextErrors.hook = "Hook pembuka maksimal 500 karakter.";
    }

    const ref = referenceUrl.trim();
    if (ref) {
      if (ref.length > 2048) {
        nextErrors.reference_url = "URL referensi terlalu panjang.";
      } else if (!/^https?:\/\/\S+$/i.test(ref)) {
        nextErrors.reference_url =
          "URL referensi harus diawali http:// atau https://.";
      }
    }

    const tags = parseTagInput(tagsText);
    if (tags.some((t) => t.length > 32)) {
      nextErrors.tags = "Setiap tag maksimal 32 karakter.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      const created = await createIdea(workspaceId, {
        title: trimmedTitle,
        hook: hook.trim() || null,
        description: description.trim() || null,
        category,
        format,
        platform,
        priority,
        estimated_duration: estimatedDuration.trim() || null,
        tags,
        reference_url: ref || null,
        notes: notes.trim() || null,
      });
      onCreated(created);
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.fields) {
          const mapped: Record<string, string> = {};
          for (const [key, messages] of Object.entries(err.fields)) {
            if (messages.length > 0) {
              mapped[key.split(".")[0]] = messages[0];
            }
          }
          setErrors(mapped);
        }
        setBannerError(err.message);
      } else {
        setBannerError("Gagal menyimpan ide baru. Silakan coba lagi.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {bannerError ? <AlertBanner tone="danger" message={bannerError} /> : null}

      <InputField
        label="Judul ide"
        required
        maxLength={160}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Contoh: Kenapa 3 detik pertama menentukan penonton lanjut nonton"
        error={errors.title}
      />

      <TextareaField
        label="Hook pembuka (opsional)"
        rows={2}
        maxLength={500}
        value={hook}
        onChange={(e) => setHook(e.target.value)}
        placeholder="Kalimat pertama untuk menarik perhatian penonton di 3 detik awal..."
        hint="Hook akan otomatis dibawa ke tab Naskah saat ide masuk ke produksi."
        error={errors.hook}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          label="Kategori"
          value={category}
          onChange={(e) => setCategory(e.target.value as IdeaCategory)}
          options={IDEA_CATEGORY_OPTIONS}
          error={errors.category}
        />
        <SelectField
          label="Platform utama"
          value={platform}
          onChange={(e) => setPlatform(e.target.value as IdeaPlatform)}
          options={IDEA_PLATFORM_OPTIONS.map((opt) => ({
            value: opt.value,
            label: opt.label,
          }))}
          error={errors.platform}
        />
        <SelectField
          label="Format konten"
          value={format}
          onChange={(e) => setFormat(e.target.value as ContentFormat)}
          options={CONTENT_FORMAT_OPTIONS}
          error={errors.format}
        />
        <SelectField
          label="Prioritas"
          value={priority}
          onChange={(e) => setPriority(e.target.value as IdeaPriority)}
          options={IDEA_PRIORITY_OPTIONS}
          error={errors.priority}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <InputField
          label="Estimasi durasi (opsional)"
          maxLength={40}
          value={estimatedDuration}
          onChange={(e) => setEstimatedDuration(e.target.value)}
          placeholder="Mis. 45–60 detik atau 5 menit"
          error={errors.estimated_duration}
        />
        <InputField
          label="Tag (pisahkan dengan koma)"
          value={tagsText}
          onChange={(e) => setTagsText(e.target.value)}
          placeholder="edukasi, hook, stickman"
          error={errors.tags}
        />
      </div>

      <TextareaField
        label="Deskripsi konsep (opsional)"
        rows={3}
        maxLength={5000}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Ringkas sudut pandang utama, poin inti, atau alur visual singkat."
        error={errors.description}
      />

      <InputField
        label="Link referensi (opsional)"
        type="url"
        value={referenceUrl}
        onChange={(e) => setReferenceUrl(e.target.value)}
        placeholder="https://youtube.com/watch?v=..."
        hint="Hanya tautan http:// atau https://. Sistem tidak menarik isi halaman otomatis."
        error={errors.reference_url}
      />

      <TextareaField
        label="Catatan produksi (opsional)"
        rows={2}
        maxLength={5000}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Catatan gaya animasi, aset audio, atau CTA penutup."
        error={errors.notes}
      />

      <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={onClose}
          disabled={saving}
        >
          Batal
        </Button>
        <Button type="submit" variant="primary" size="md" disabled={saving}>
          {saving ? "Menyimpan..." : "Simpan ide"}
        </Button>
      </div>
    </form>
  );
}

export function IdeaCreateModal({
  open,
  workspaceId,
  onClose,
  onCreated,
}: IdeaCreateModalProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Tambah Ide Konten"
      description="Simpan konsep, hook pembuka, kategori, dan target platform sebelum masuk tahap produksi."
      maxWidthClass="max-w-xl"
    >
      {open ? (
        <IdeaCreateModalForm
          workspaceId={workspaceId}
          onClose={onClose}
          onCreated={onCreated}
        />
      ) : null}
    </ModalDialog>
  );
}
