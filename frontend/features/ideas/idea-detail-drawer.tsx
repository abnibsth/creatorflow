"use client";

import Link from "next/link";
import { useEffect, useId, useState, type FormEvent } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button, buttonClasses } from "@/components/ui/button";
import {
  ArchiveIcon,
  ArrowRightIcon,
  ExternalLinkIcon,
  RotateCcwIcon,
  Trash2Icon,
  XIcon,
} from "@/components/ui/icons";
import { InputField } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { TextareaField } from "@/components/ui/textarea";
import { updateIdea } from "@/lib/api/client";
import {
  ApiClientError,
  type ContentFormat,
  type IdeaCategory,
  type IdeaItem,
  type IdeaPlatform,
  type IdeaPriority,
} from "@/lib/api/types";
import {
  CONTENT_FORMAT_LABELS,
  CONTENT_FORMAT_OPTIONS,
  IDEA_CATEGORY_LABELS,
  IDEA_CATEGORY_OPTIONS,
  IDEA_PLATFORM_LABELS,
  IDEA_PLATFORM_OPTIONS,
  IDEA_PRIORITY_LABELS,
  IDEA_PRIORITY_OPTIONS,
  formatDateTimeInTimezone,
  parseTagInput,
} from "@/lib/production-meta";
import { isSafeHttpUrl } from "./idea-preferences";

interface IdeaDetailDrawerProps {
  idea: IdeaItem | null;
  workspaceId: string;
  timezone: string;
  canEdit: boolean;
  busy: boolean;
  onClose: () => void;
  onUpdated: (updated: IdeaItem) => void;
  onRefreshList: () => Promise<void>;
  onConvert: (idea: IdeaItem) => Promise<void>;
  onArchiveToggle: (idea: IdeaItem) => Promise<void>;
  onPermanentDelete: (idea: IdeaItem) => Promise<void>;
}

function IdeaDetailDrawerInner({
  idea,
  workspaceId,
  timezone,
  canEdit,
  busy,
  onClose,
  onUpdated,
  onRefreshList,
  onConvert,
  onArchiveToggle,
  onPermanentDelete,
}: Omit<IdeaDetailDrawerProps, "idea"> & { idea: IdeaItem }) {
  const titleId = useId();
  const [title, setTitle] = useState(idea.title);
  const [hook, setHook] = useState(idea.hook ?? "");
  const [description, setDescription] = useState(idea.description ?? "");
  const [category, setCategory] = useState<IdeaCategory>(
    idea.category ?? "umum",
  );
  const [platform, setPlatform] = useState<IdeaPlatform>(
    idea.platform ?? "tiktok",
  );
  const [format, setFormat] = useState<ContentFormat>(idea.format);
  const [priority, setPriority] = useState<IdeaPriority>(
    idea.priority ?? "medium",
  );
  const [estimatedDuration, setEstimatedDuration] = useState(
    idea.estimated_duration ?? "",
  );
  const [tagsText, setTagsText] = useState((idea.tags ?? []).join(", "));
  const [referenceUrl, setReferenceUrl] = useState(idea.reference_url ?? "");
  const [notes, setNotes] = useState(idea.notes ?? "");

  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [versionConflict, setVersionConflict] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isArchived = idea.archived_at !== null;
  const isConverted = idea.converted_content_id !== null;

  const isDirty =
    title.trim() !== idea.title.trim() ||
    hook.trim() !== (idea.hook ?? "").trim() ||
    description.trim() !== (idea.description ?? "").trim() ||
    category !== (idea.category ?? "umum") ||
    platform !== (idea.platform ?? "tiktok") ||
    format !== idea.format ||
    priority !== (idea.priority ?? "medium") ||
    estimatedDuration.trim() !== (idea.estimated_duration ?? "").trim() ||
    parseTagInput(tagsText).join(",") !== (idea.tags ?? []).join(",") ||
    referenceUrl.trim() !== (idea.reference_url ?? "").trim() ||
    notes.trim() !== (idea.notes ?? "").trim();

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canEdit) {
      return;
    }

    setBannerError(null);
    setVersionConflict(false);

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
      const updated = await updateIdea(workspaceId, idea.id, {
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
        version: idea.version,
      });
      onUpdated(updated);
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === "VERSION_CONFLICT") {
          setVersionConflict(true);
        }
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
        setBannerError("Gagal menyimpan perubahan ide.");
      }
    } finally {
      setSaving(false);
    }
  };

  const disabled = busy || saving;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <button
        type="button"
        aria-label="Tutup panel detail ide"
        onClick={onClose}
        className="fixed inset-0 bg-ink/35 transition-opacity"
      />

      <div className="relative z-10 flex h-full w-full max-w-[500px] flex-col border-l border-border bg-surface shadow-xl">
        {/* Drawer Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {isArchived ? (
                <StatusBadge tone="neutral" label="Arsip" />
              ) : isConverted ? (
                <StatusBadge tone="success" label="Masuk produksi" />
              ) : (
                <StatusBadge tone="accent" label="Belum digarap" />
              )}
              <span className="text-xs text-muted tabular-nums">
                Diperbarui {formatDateTimeInTimezone(idea.updated_at, timezone)}
              </span>
            </div>
            <h2
              id={titleId}
              className="truncate text-base font-semibold tracking-tight text-ink"
            >
              {idea.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-muted transition-colors hover:bg-canvas hover:text-ink cursor-pointer"
          >
            <XIcon className="h-[18px] w-[18px]" />
          </button>
        </div>

        {/* Quick workflow bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-canvas/70 px-5 py-3">
          <div>
            {isConverted && idea.converted_content_id ? (
              <Link
                href={`/app/${workspaceId}/content/${idea.converted_content_id}`}
                className={buttonClasses("primary", "sm")}
              >
                <span>Buka di produksi</span>
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
            ) : canEdit && !isArchived ? (
              <Button
                variant="primary"
                size="sm"
                disabled={disabled}
                onClick={() => void onConvert(idea)}
              >
                <span>{busy ? "Memproses..." : "Mulai produksi"}</span>
                <ArrowRightIcon className="h-4 w-4" />
              </Button>
            ) : (
              <span className="text-xs text-muted">
                {isArchived
                  ? "Pulihkan ide terlebih dahulu untuk masuk produksi."
                  : "Mode baca saja (Viewer)."}
              </span>
            )}
          </div>

          {canEdit ? (
            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                disabled={disabled}
                onClick={() => void onArchiveToggle(idea)}
              >
                {isArchived ? (
                  <>
                    <RotateCcwIcon className="h-4 w-4 text-muted" />
                    <span>Pulihkan</span>
                  </>
                ) : (
                  <>
                    <ArchiveIcon className="h-4 w-4 text-muted" />
                    <span>Arsipkan</span>
                  </>
                )}
              </Button>

              {!isConverted ? (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setConfirmDelete((prev) => !prev)}
                  aria-label="Hapus permanen ide"
                  title="Hapus permanen"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-border bg-surface text-muted transition-colors hover:border-danger/40 hover:bg-danger/5 hover:text-danger disabled:opacity-50 cursor-pointer"
                >
                  <Trash2Icon className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Inline permanent delete confirmation */}
        {confirmDelete && canEdit && !isConverted ? (
          <div className="shrink-0 border-b border-danger/25 bg-danger/5 px-5 py-3">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[13px] text-danger">
                Hapus ide ini secara permanen? Tindakan ini tidak bisa dibatalkan.
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={disabled}
                  onClick={() => setConfirmDelete(false)}
                >
                  Batal
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={disabled}
                  onClick={() => void onPermanentDelete(idea)}
                >
                  Hapus permanen
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Drawer Body */}
        {canEdit ? (
          <form
            onSubmit={handleSave}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {bannerError ? (
                <div className="space-y-2">
                  <AlertBanner tone="danger" message={bannerError} />
                  {versionConflict ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void onRefreshList()}
                    >
                      Muat versi terbaru
                    </Button>
                  ) : null}
                </div>
              ) : null}

              <InputField
                label="Judul ide"
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                error={errors.title}
              />

              <TextareaField
                label="Hook pembuka"
                rows={2}
                maxLength={500}
                value={hook}
                onChange={(e) => setHook(e.target.value)}
                placeholder="Kalimat pembuka 3 detik pertama..."
                hint="Otomatis masuk ke bagian Hook di tab Naskah saat mulai produksi."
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
                  label="Platform"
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
                  label="Estimasi durasi"
                  maxLength={40}
                  value={estimatedDuration}
                  onChange={(e) => setEstimatedDuration(e.target.value)}
                  placeholder="Mis. 45–60 detik"
                  error={errors.estimated_duration}
                />
                <InputField
                  label="Tag (pisahkan koma)"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="edukasi, hook"
                  error={errors.tags}
                />
              </div>

              <TextareaField
                label="Deskripsi konsep"
                rows={3}
                maxLength={5000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Sudut pandang utama, poin inti, atau struktur video."
                error={errors.description}
              />

              <div className="space-y-1.5">
                <InputField
                  label="Link referensi"
                  type="url"
                  value={referenceUrl}
                  onChange={(e) => setReferenceUrl(e.target.value)}
                  placeholder="https://youtube.com/watch?v=..."
                  error={errors.reference_url}
                />
                {isSafeHttpUrl(referenceUrl) ? (
                  <a
                    href={referenceUrl.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-app-accent hover:underline"
                  >
                    <span>Buka link referensi</span>
                    <ExternalLinkIcon className="h-3.5 w-3.5" />
                  </a>
                ) : null}
              </div>

              <TextareaField
                label="Catatan tambahan"
                rows={3}
                maxLength={5000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Catatan visual, pacing, atau aset pendukung."
                error={errors.notes}
              />

              <div className="rounded-[9px] border border-border bg-canvas/60 px-3.5 py-2.5 text-xs text-muted space-y-1">
                <p>
                  Dibuat: {formatDateTimeInTimezone(idea.created_at, timezone)}
                </p>
                {isConverted ? (
                  <p>
                    Ide ini sudah terhubung dengan item produksi aktif sehingga tidak dapat dihapus permanen.
                  </p>
                ) : null}
              </div>
            </div>

            {/* Sticky Drawer Footer */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border bg-surface px-5 py-3.5">
              <span className="text-xs text-muted">
                {isDirty ? "Ada perubahan belum disimpan" : "Semua tersimpan"}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={onClose}
                  disabled={saving}
                >
                  Tutup
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={saving || !isDirty}
                >
                  {saving ? "Menyimpan..." : "Simpan perubahan"}
                </Button>
              </div>
            </div>
          </form>
        ) : (
          /* Read-only drawer body for Viewers */
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm">
            {idea.hook ? (
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted">Hook pembuka</p>
                <p className="rounded-[8px] border border-border bg-canvas px-3.5 py-2.5 text-ink">
                  &ldquo;{idea.hook}&rdquo;
                </p>
              </div>
            ) : null}

            <dl className="grid grid-cols-2 gap-3 rounded-[9px] border border-border bg-canvas/60 p-3.5 text-[13px]">
              <div>
                <dt className="text-xs text-muted">Kategori</dt>
                <dd className="font-medium text-ink">
                  {IDEA_CATEGORY_LABELS[idea.category ?? "umum"] ?? "Umum"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Platform</dt>
                <dd className="font-medium text-ink">
                  {IDEA_PLATFORM_LABELS[idea.platform ?? "tiktok"] ?? "TikTok"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Format</dt>
                <dd className="font-medium text-ink">
                  {CONTENT_FORMAT_LABELS[idea.format] ?? idea.format}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Prioritas</dt>
                <dd className="font-medium text-ink">
                  {IDEA_PRIORITY_LABELS[idea.priority ?? "medium"] ?? "Sedang"}
                </dd>
              </div>
              {idea.estimated_duration ? (
                <div className="col-span-2">
                  <dt className="text-xs text-muted">Estimasi durasi</dt>
                  <dd className="font-medium text-ink">
                    {idea.estimated_duration}
                  </dd>
                </div>
              ) : null}
            </dl>

            {idea.description ? (
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted">Deskripsi</p>
                <p className="whitespace-pre-line leading-relaxed text-ink/90">
                  {idea.description}
                </p>
              </div>
            ) : null}

            {idea.notes ? (
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted">Catatan</p>
                <p className="whitespace-pre-line leading-relaxed text-muted">
                  {idea.notes}
                </p>
              </div>
            ) : null}

            {(idea.tags ?? []).length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {idea.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-border bg-canvas px-2.5 py-0.5 text-xs text-muted"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            ) : null}

            {isSafeHttpUrl(idea.reference_url) ? (
              <a
                href={idea.reference_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-app-accent hover:underline"
              >
                <span>Buka link referensi</span>
                <ExternalLinkIcon className="h-3.5 w-3.5" />
              </a>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

export function IdeaDetailDrawer(props: IdeaDetailDrawerProps) {
  const { idea, onClose } = props;

  useEffect(() => {
    if (!idea) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [idea, onClose]);

  if (!idea) {
    return null;
  }

  return (
    <IdeaDetailDrawerInner
      key={`${idea.id}-${idea.version}`}
      {...props}
      idea={idea}
    />
  );
}
