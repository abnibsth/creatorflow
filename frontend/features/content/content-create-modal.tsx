"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import {
  ArrowRightIcon,
  ClapperboardIcon,
  LightbulbIcon,
  SearchIcon,
} from "@/components/ui/icons";
import { InputField } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";
import { TextareaField } from "@/components/ui/textarea";
import { convertIdea, createContent, listIdeas } from "@/lib/api/client";
import {
  ApiClientError,
  type ContentFormat,
  type ContentItem,
  type IdeaCategory,
  type IdeaItem,
  type IdeaPriority,
  type Platform,
} from "@/lib/api/types";
import {
  CHECKLIST_TEMPLATES,
  CONTENT_FORMAT_OPTIONS,
  IDEA_CATEGORY_LABELS,
  IDEA_CATEGORY_OPTIONS,
  IDEA_PLATFORM_LABELS,
  IDEA_PRIORITY_LABELS,
  IDEA_PRIORITY_OPTIONS,
  PLATFORM_OPTIONS,
  localDateInputToIso,
} from "@/lib/production-meta";

interface ContentCreateModalProps {
  open: boolean;
  workspaceId: string;
  onClose: () => void;
  onCreated: (content: ContentItem, source: "scratch" | "idea") => void;
}

type CreateMode = "scratch" | "idea";

const CHECKLIST_TEMPLATE_SELECT = [
  { value: "", label: "Tanpa checklist awal" },
  ...CHECKLIST_TEMPLATES.map((tpl) => ({
    value: tpl.id,
    label: `${tpl.label} (${tpl.tasks.length} tugas)`,
  })),
];

function ContentCreateModalBody({
  workspaceId,
  onClose,
  onCreated,
}: Omit<ContentCreateModalProps, "open">) {
  const [mode, setMode] = useState<CreateMode>("scratch");

  // Create-from-scratch state (only title is required!)
  const [title, setTitle] = useState("");
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [format, setFormat] = useState<ContentFormat>("short_video");
  const [category, setCategory] = useState<IdeaCategory>("umum");
  const [priority, setPriority] = useState<IdeaPriority>("medium");
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");
  const [templateId, setTemplateId] = useState("");

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Pick-from-ideas state
  const [ideaQuery, setIdeaQuery] = useState("");
  const [ideas, setIdeas] = useState<IdeaItem[]>([]);
  const [ideasLoading, setIdeasLoading] = useState(false);
  const [ideasError, setIdeasError] = useState<string | null>(null);
  const [convertingId, setConvertingId] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== "idea") {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setIdeasLoading(true);
      setIdeasError(null);
      void listIdeas(
        workspaceId,
        {
          status: "unconverted",
          q: ideaQuery.trim() || undefined,
          page: 1,
          per_page: 20,
        },
        controller.signal,
      )
        .then((res) => {
          if (!controller.signal.aborted) {
            setIdeas(res.data);
          }
        })
        .catch((err) => {
          if (controller.signal.aborted) {
            return;
          }
          setIdeasError(
            err instanceof ApiClientError
              ? err.message
              : "Gagal memuat daftar ide dari Kotak Ide.",
          );
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setIdeasLoading(false);
          }
        });
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [mode, ideaQuery, workspaceId]);

  const togglePlatform = (platform: Platform) => {
    setPlatforms((prev) =>
      prev.includes(platform)
        ? prev.filter((item) => item !== platform)
        : [...prev, platform],
    );
  };

  const handleScratchSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBannerError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrors({ title: "Judul konten wajib diisi." });
      return;
    }
    if (trimmedTitle.length > 160) {
      setErrors({ title: "Judul konten maksimal 160 karakter." });
      return;
    }

    setErrors({});
    setSubmitting(true);

    const selectedTemplate = CHECKLIST_TEMPLATES.find(
      (tpl) => tpl.id === templateId,
    );

    try {
      const created = await createContent(workspaceId, {
        title: trimmedTitle,
        category,
        format,
        priority,
        platforms,
        due_at: localDateInputToIso(dueDate),
        notes: notes.trim() || null,
        checklist_items: selectedTemplate ? selectedTemplate.tasks : undefined,
      });
      onCreated(created, "scratch");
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
        setBannerError("Gagal membuat konten baru. Silakan coba lagi.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConvertIdea = async (idea: IdeaItem) => {
    if (convertingId) {
      return;
    }
    setConvertingId(idea.id);
    setIdeasError(null);

    try {
      const result = await convertIdea(workspaceId, idea.id);
      onCreated(result.content, "idea");
      onClose();
    } catch (err) {
      setIdeasError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal memindahkan ide ke produksi.",
      );
      setConvertingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Mode Switcher */}
      <div
        role="tablist"
        aria-label="Sumber pembuatan konten"
        className="grid grid-cols-2 gap-1 rounded-[9px] border border-border bg-canvas p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "scratch"}
          onClick={() => {
            setMode("scratch");
            setBannerError(null);
          }}
          className={`flex h-9 items-center justify-center gap-2 rounded-[7px] px-3 text-sm font-medium transition-colors cursor-pointer ${
            mode === "scratch"
              ? "bg-surface text-ink shadow-xs ring-1 ring-border"
              : "text-muted hover:text-ink"
          }`}
        >
          <ClapperboardIcon className="h-[18px] w-[18px]" />
          <span>Buat dari nol</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === "idea"}
          onClick={() => {
            setMode("idea");
            setIdeasError(null);
          }}
          className={`flex h-9 items-center justify-center gap-2 rounded-[7px] px-3 text-sm font-medium transition-colors cursor-pointer ${
            mode === "idea"
              ? "bg-surface text-ink shadow-xs ring-1 ring-border"
              : "text-muted hover:text-ink"
          }`}
        >
          <LightbulbIcon className="h-[18px] w-[18px]" />
          <span>Pilih dari Kotak Ide</span>
        </button>
      </div>

      {mode === "scratch" ? (
        <form onSubmit={handleScratchSubmit} className="space-y-4">
          {bannerError ? <AlertBanner tone="danger" message={bannerError} /> : null}

          <InputField
            label="Judul konten"
            required
            autoFocus
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: 3 pola hook 3 detik yang bikin penonton betah"
            error={errors.title}
          />

          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium text-ink">
              Platform target (opsional)
            </legend>
            <div className="flex flex-wrap gap-2">
              {PLATFORM_OPTIONS.map((option) => {
                const selected = platforms.includes(option.value);
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => togglePlatform(option.value)}
                    className={`h-9 rounded-[8px] border px-3 text-[13px] font-medium transition-colors cursor-pointer ${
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

          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField
              label="Format konten"
              value={format}
              onChange={(e) => setFormat(e.target.value as ContentFormat)}
              options={CONTENT_FORMAT_OPTIONS}
              error={errors.format}
            />
            <SelectField
              label="Kategori"
              value={category}
              onChange={(e) => setCategory(e.target.value as IdeaCategory)}
              options={IDEA_CATEGORY_OPTIONS}
              error={errors.category}
            />
            <SelectField
              label="Prioritas"
              value={priority}
              onChange={(e) => setPriority(e.target.value as IdeaPriority)}
              options={IDEA_PRIORITY_OPTIONS}
              error={errors.priority}
            />
            <InputField
              label="Tenggat produksi (opsional)"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              error={errors.due_at}
            />
          </div>

          <SelectField
            label="Template checklist awal (opsional)"
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            options={CHECKLIST_TEMPLATE_SELECT}
          />

          <TextareaField
            label="Deskripsi atau catatan singkat (opsional)"
            rows={2}
            maxLength={5000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Arahan visual, sudut pandang utama, atau kebutuhan aset."
            error={errors.notes}
          />

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={submitting}
              onClick={onClose}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={submitting}
            >
              {submitting ? "Membuat..." : "Buat konten"}
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-3.5">
          <div className="relative">
            <label htmlFor="pick-idea-search" className="sr-only">
              Cari ide yang belum digarap
            </label>
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              id="pick-idea-search"
              type="search"
              value={ideaQuery}
              onChange={(e) => setIdeaQuery(e.target.value)}
              placeholder="Cari ide di Kotak Ide..."
              className="h-9 w-full rounded-[8px] border border-border bg-surface pr-3 pl-9 text-sm text-ink placeholder:text-muted/75 focus:border-app-accent"
            />
          </div>

          {ideasError ? <AlertBanner tone="danger" message={ideasError} /> : null}

          {ideasLoading ? (
            <div className="space-y-2" aria-busy="true">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-16 animate-pulse rounded-[9px] border border-border bg-canvas"
                />
              ))}
            </div>
          ) : ideas.length === 0 ? (
            <div className="rounded-[10px] border border-border bg-canvas/60 px-4 py-6 text-center space-y-2">
              <p className="text-sm font-medium text-ink">
                {ideaQuery.trim()
                  ? "Tidak ada ide yang cocok"
                  : "Belum ada ide yang belum digarap"}
              </p>
              <p className="text-[13px] text-muted">
                {ideaQuery.trim()
                  ? "Coba kata kunci lain atau buat konten langsung dari nol."
                  : "Tambahkan atau simpan rekomendasi di Kotak Ide, atau buat konten baru dari tab sebelah."}
              </p>
              <div className="flex justify-center gap-2 pt-1">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setMode("scratch")}
                >
                  Buat dari nol
                </Button>
                <Link
                  href={`/app/${workspaceId}/ideas`}
                  onClick={onClose}
                  className="inline-flex h-9 items-center rounded-[8px] border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-canvas"
                >
                  Buka Kotak Ide
                </Link>
              </div>
            </div>
          ) : (
            <ul className="max-h-[340px] divide-y divide-border overflow-y-auto rounded-[10px] border border-border bg-surface">
              {ideas.map((idea) => {
                const isBusy = convertingId === idea.id;
                return (
                  <li
                    key={idea.id}
                    className="flex flex-col gap-2.5 px-3.5 py-3 hover:bg-canvas/60 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="truncate text-sm font-semibold text-ink">
                        {idea.title}
                      </p>
                      {idea.hook ? (
                        <p className="line-clamp-1 text-xs text-muted">
                          &ldquo;{idea.hook}&rdquo;
                        </p>
                      ) : null}
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                        <span>
                          {IDEA_PLATFORM_LABELS[idea.platform ?? "tiktok"] ??
                            "TikTok"}
                        </span>
                        <span>·</span>
                        <span>
                          {IDEA_CATEGORY_LABELS[idea.category ?? "umum"] ??
                            "Umum"}
                        </span>
                        <span>·</span>
                        <span>
                          Prioritas{" "}
                          {IDEA_PRIORITY_LABELS[idea.priority ?? "medium"] ??
                            "Sedang"}
                        </span>
                      </div>
                    </div>

                    <Button
                      variant="primary"
                      size="sm"
                      disabled={convertingId !== null}
                      onClick={() => void handleConvertIdea(idea)}
                      className="shrink-0"
                    >
                      <span>{isBusy ? "Memindahkan..." : "Pilih ide"}</span>
                      <ArrowRightIcon className="h-3.5 w-3.5" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}

          <p className="text-xs text-muted">
            Judul, hook pembuka, kategori, prioritas, platform, tag, dan referensi akan otomatis terbawa tanpa membuat duplikat.
          </p>
        </div>
      )}
    </div>
  );
}

export function ContentCreateModal({
  open,
  onClose,
  ...rest
}: ContentCreateModalProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Konten Baru"
      description="Mulai konten dari nol atau tarik ide siap garap dari Kotak Ide ke tahap Draft."
      maxWidthClass="max-w-xl"
    >
      {open ? <ContentCreateModalBody onClose={onClose} {...rest} /> : null}
    </ModalDialog>
  );
}
