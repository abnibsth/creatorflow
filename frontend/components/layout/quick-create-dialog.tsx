"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import { ClapperboardIcon, LightbulbIcon } from "@/components/ui/icons";
import { InputField } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";
import { TextareaField } from "@/components/ui/textarea";
import { createContent, createIdea } from "@/lib/api/client";
import {
  ApiClientError,
  type ContentFormat,
  type Platform,
} from "@/lib/api/types";
import {
  CONTENT_FORMAT_OPTIONS,
  PLATFORM_OPTIONS,
  localDateInputToIso,
} from "@/lib/production-meta";
import type { QuickCreateMode } from "./workspace-actions-context";

interface QuickCreateDialogProps {
  open: boolean;
  initialMode: QuickCreateMode;
  workspaceId: string;
  canEdit: boolean;
  onClose: () => void;
}

interface QuickCreateInnerProps {
  initialMode: QuickCreateMode;
  workspaceId: string;
  canEdit: boolean;
  onClose: () => void;
}

function QuickCreateInner({
  initialMode,
  workspaceId,
  canEdit,
  onClose,
}: QuickCreateInnerProps) {
  const router = useRouter();
  const titleInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<QuickCreateMode>(initialMode);
  const [title, setTitle] = useState("");
  const [format, setFormat] = useState<ContentFormat>("short_video");
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [dueDate, setDueDate] = useState("");
  const [referenceUrl, setReferenceUrl] = useState("");
  const [notes, setNotes] = useState("");

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    titleInputRef.current?.focus();
  }, [mode]);

  const togglePlatform = (platform: Platform) => {
    setPlatforms((prev) =>
      prev.includes(platform)
        ? prev.filter((item) => item !== platform)
        : [...prev, platform],
    );
  };

  const switchMode = (next: QuickCreateMode) => {
    if (submitting || next === mode) {
      return;
    }
    setMode(next);
    setErrors({});
    setBannerError(null);
  };

  const submitForm = async (openScriptAfter = false) => {
    if (!canEdit || submitting) {
      return;
    }

    setBannerError(null);
    const trimmedTitle = title.trim();
    const trimmedRef = referenceUrl.trim();
    const nextErrors: Record<string, string> = {};

    if (!trimmedTitle) {
      nextErrors.title =
        mode === "content"
          ? "Judul konten wajib diisi."
          : "Judul ide wajib diisi.";
    } else if (trimmedTitle.length > 160) {
      nextErrors.title = "Judul maksimal 160 karakter.";
    }

    if (trimmedRef && !/^https?:\/\/\S+$/i.test(trimmedRef)) {
      nextErrors.reference_url =
        "Tautan referensi harus diawali http:// atau https://.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      if (nextErrors.title) {
        titleInputRef.current?.focus();
      }
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      if (mode === "content") {
        const created = await createContent(workspaceId, {
          title: trimmedTitle,
          format,
          platforms,
          due_at: localDateInputToIso(dueDate),
          notes: notes.trim() || null,
        });
        onClose();
        const targetHref = openScriptAfter
          ? `/app/${workspaceId}/content/${created.id}?tab=script`
          : `/app/${workspaceId}/content/${created.id}`;
        router.push(targetHref);
        router.refresh();
      } else {
        await createIdea(workspaceId, {
          title: trimmedTitle,
          format,
          reference_url: trimmedRef || null,
          description: notes.trim() || null,
        });
        onClose();
        router.push(`/app/${workspaceId}/ideas`);
        router.refresh();
      }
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
        setBannerError(
          mode === "content"
            ? "Gagal membuat item konten. Silakan coba lagi."
            : "Gagal menyimpan ide baru. Silakan coba lagi.",
        );
      }
      setSubmitting(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitForm(false);
  };

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Jenis item baru"
        className="grid grid-cols-2 gap-1 rounded-[8px] border border-border bg-canvas p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "content"}
          onClick={() => switchMode("content")}
          className={`flex min-h-9 items-center justify-center gap-2 rounded-[6px] px-3 text-sm font-medium transition-colors cursor-pointer ${
            mode === "content"
              ? "bg-surface text-ink shadow-xs ring-1 ring-border"
              : "text-muted hover:text-ink"
          }`}
        >
          <ClapperboardIcon className="h-[18px] w-[18px]" />
          <span>Konten produksi</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "idea"}
          onClick={() => switchMode("idea")}
          className={`flex min-h-9 items-center justify-center gap-2 rounded-[6px] px-3 text-sm font-medium transition-colors cursor-pointer ${
            mode === "idea"
              ? "bg-surface text-ink shadow-xs ring-1 ring-border"
              : "text-muted hover:text-ink"
          }`}
        >
          <LightbulbIcon className="h-[18px] w-[18px]" />
          <span>Ide konten</span>
        </button>
      </div>

      {!canEdit ? (
        <AlertBanner
          tone="info"
          message="Peran Anda di workspace ini adalah Viewer sehingga tidak dapat membuat konten atau ide baru."
        />
      ) : null}

      {bannerError ? <AlertBanner tone="danger" message={bannerError} /> : null}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <InputField
          ref={titleInputRef}
          label={mode === "content" ? "Judul konten" : "Judul ide"}
          name="quick_title"
          placeholder={
            mode === "content"
              ? "Contoh: 3 kesalahan hook video pendek yang bikin penonton skip"
              : "Contoh: Animasi stickman tentang manajemen waktu kreator"
          }
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={errors.title}
          disabled={!canEdit || submitting}
          maxLength={160}
          required
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Format konten"
            name="quick_format"
            value={format}
            onChange={(e) => setFormat(e.target.value as ContentFormat)}
            options={CONTENT_FORMAT_OPTIONS}
            error={errors.format}
            disabled={!canEdit || submitting}
          />

          {mode === "content" ? (
            <InputField
              label="Tenggat produksi (opsional)"
              name="quick_due_date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              disabled={!canEdit || submitting}
            />
          ) : (
            <InputField
              label="Tautan referensi (opsional)"
              name="quick_reference_url"
              type="url"
              placeholder="https://..."
              value={referenceUrl}
              onChange={(e) => setReferenceUrl(e.target.value)}
              error={errors.reference_url}
              disabled={!canEdit || submitting}
            />
          )}
        </div>

        {mode === "content" ? (
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium text-ink">
              Target platform (opsional)
            </legend>
            <div className="flex flex-wrap gap-2">
              {PLATFORM_OPTIONS.map((option) => {
                const selected = platforms.includes(option.value);
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    disabled={!canEdit || submitting}
                    onClick={() => togglePlatform(option.value)}
                    className={`min-h-9 rounded-[8px] border px-3 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                      selected
                        ? "border-app-accent bg-app-accent/10 text-app-accent"
                        : "border-border bg-surface text-muted hover:bg-canvas hover:text-ink"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ) : null}

        <TextareaField
          label={
            mode === "content"
              ? "Catatan singkat (opsional)"
              : "Deskripsi atau sudut pandang ide (opsional)"
          }
          name="quick_notes"
          rows={3}
          placeholder={
            mode === "content"
              ? "Tujuan video, poin penting, atau kebutuhan aset awal..."
              : "Kenapa ide ini relevan, target penonton, atau hook awal..."
          }
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={!canEdit || submitting}
        />

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={submitting}
          >
            Batal
          </Button>
          {mode === "content" ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={!canEdit || submitting}
              onClick={() => void submitForm(true)}
            >
              Simpan &amp; tulis naskah
            </Button>
          ) : null}
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={!canEdit || submitting}
          >
            {submitting
              ? "Menyimpan..."
              : mode === "content"
                ? "Buat konten"
                : "Simpan ide"}
          </Button>
        </div>
      </form>
    </div>
  );
}

export function QuickCreateDialog({
  open,
  initialMode,
  workspaceId,
  canEdit,
  onClose,
}: QuickCreateDialogProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Buat item baru"
      description="Tambahkan item produksi atau tangkap ide baru langsung ke workspace aktif."
      maxWidthClass="max-w-lg"
    >
      {open ? (
        <QuickCreateInner
          initialMode={initialMode}
          workspaceId={workspaceId}
          canEdit={canEdit}
          onClose={onClose}
        />
      ) : null}
    </ModalDialog>
  );
}
