"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import {
  BookOpenIcon,
  FileTextIcon,
  LightbulbIcon,
  SearchIcon,
} from "@/components/ui/icons";
import { InputField } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";
import { TextareaField } from "@/components/ui/textarea";
import {
  convertIdeaToContent,
  createContent,
  listIdeas,
  saveContentScript,
  transitionContentStage,
} from "@/lib/api/client";
import {
  ApiClientError,
  type ContentFormat,
  type IdeaItem,
  type Platform,
} from "@/lib/api/types";
import {
  CONTENT_FORMAT_LABELS,
  CONTENT_FORMAT_OPTIONS,
  IDEA_PLATFORM_LABELS,
  PLATFORM_OPTIONS,
} from "@/lib/production-meta";
import {
  SCRIPT_TEMPLATES,
  templateToSceneInputs,
  type ScriptTemplate,
} from "./script-templates";

export type CreateScriptTab = "blank" | "template" | "idea";

interface ScriptCreateModalProps {
  open: boolean;
  workspaceId: string;
  initialTab?: CreateScriptTab;
  initialTemplateId?: string;
  onClose: () => void;
  onCreated: (contentId: string) => void;
}

function ScriptCreateModalBody({
  workspaceId,
  initialTab = "blank",
  initialTemplateId,
  onClose,
  onCreated,
}: Omit<ScriptCreateModalProps, "open">) {
  const [tab, setTab] = useState<CreateScriptTab>(initialTab);
  const [saving, setSaving] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Blank form state
  const [blankTitle, setBlankTitle] = useState("");
  const [blankFormat, setBlankFormat] = useState<ContentFormat>("short_video");
  const [blankPlatforms, setBlankPlatforms] = useState<Platform[]>(["tiktok"]);
  const [blankRefUrl, setBlankRefUrl] = useState("");
  const [blankNotes, setBlankNotes] = useState("");

  // Template form state
  const defaultTemplate =
    SCRIPT_TEMPLATES.find((t) => t.id === initialTemplateId) ??
    SCRIPT_TEMPLATES[0];
  const [selectedTemplateId, setSelectedTemplateId] = useState(
    defaultTemplate.id,
  );
  const [templateTitle, setTemplateTitle] = useState("");
  const [templatePlatforms, setTemplatePlatforms] = useState<Platform[]>(
    defaultTemplate.recommendedPlatforms,
  );

  // Idea conversion tab state
  const [ideas, setIdeas] = useState<IdeaItem[]>([]);
  const [ideasLoaded, setIdeasLoaded] = useState(false);
  const [ideaQuery, setIdeaQuery] = useState("");
  const [convertingIdeaId, setConvertingIdeaId] = useState<string | null>(null);

  useEffect(() => {
    if (tab !== "idea" || ideasLoaded) {
      return;
    }
    const controller = new AbortController();
    void listIdeas(
      workspaceId,
      { status: "active", page: 1, per_page: 50, sort: "updated_desc" },
      controller.signal,
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setIdeas(res.data);
          setIdeasLoaded(true);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setIdeas([]);
          setIdeasLoaded(true);
        }
      });
    return () => controller.abort();
  }, [tab, ideasLoaded, workspaceId]);

  const selectedTemplate: ScriptTemplate =
    SCRIPT_TEMPLATES.find((t) => t.id === selectedTemplateId) ??
    SCRIPT_TEMPLATES[0];

  const togglePlatform = (
    list: Platform[],
    setter: (next: Platform[]) => void,
    value: Platform,
  ) => {
    if (list.includes(value)) {
      setter(list.filter((p) => p !== value));
    } else {
      setter([...list, value]);
    }
  };

  const handleSelectTemplate = (tpl: ScriptTemplate) => {
    setSelectedTemplateId(tpl.id);
    setTemplatePlatforms(tpl.recommendedPlatforms);
    setBannerError(null);
  };

  const handleCreateBlank = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBannerError(null);
    const trimmedTitle = blankTitle.trim();
    const errors: Record<string, string> = {};
    if (!trimmedTitle) {
      errors.title = "Judul naskah wajib diisi.";
    }
    const trimmedUrl = blankRefUrl.trim();
    if (trimmedUrl && !/^https?:\/\/\S+$/i.test(trimmedUrl)) {
      errors.source_reference_url =
        "Tautan referensi harus diawali http:// atau https://.";
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      const created = await createContent(workspaceId, {
        title: trimmedTitle,
        format: blankFormat,
        platforms: blankPlatforms,
        notes: blankNotes.trim() || null,
        source_reference_url: trimmedUrl || null,
      });
      // Advance cleanly into scripting stage via backend transition rule
      await transitionContentStage(workspaceId, created.id, {
        stage: "scripting",
        version: created.version,
      });
      onCreated(created.id);
    } catch (err) {
      setBannerError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal membuat naskah baru. Silakan coba lagi.",
      );
      setSaving(false);
    }
  };

  const handleCreateFromTemplate = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    setBannerError(null);
    const trimmedTitle = templateTitle.trim();
    if (!trimmedTitle) {
      setFieldErrors({
        template_title: "Masukkan judul konten untuk naskah ini.",
      });
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      const created = await createContent(workspaceId, {
        title: trimmedTitle,
        format: selectedTemplate.format,
        platforms: templatePlatforms,
      });
      await transitionContentStage(workspaceId, created.id, {
        stage: "scripting",
        version: created.version,
      });
      await saveContentScript(workspaceId, created.id, {
        hook: selectedTemplate.hook,
        body: selectedTemplate.body,
        cta: selectedTemplate.cta,
        version: 0,
        scenes: templateToSceneInputs(selectedTemplate),
      });
      onCreated(created.id);
    } catch (err) {
      setBannerError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal menerapkan template naskah. Silakan coba lagi.",
      );
      setSaving(false);
    }
  };

  const handleStartFromIdea = async (idea: IdeaItem) => {
    if (convertingIdeaId || saving) return;
    setBannerError(null);
    setConvertingIdeaId(idea.id);
    try {
      const result = await convertIdeaToContent(workspaceId, idea.id);
      if (result.content.stage === "draft") {
        await transitionContentStage(workspaceId, result.content.id, {
          stage: "scripting",
          version: result.content.version,
        });
      }
      onCreated(result.content.id);
    } catch (err) {
      setBannerError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal mengonversi ide menjadi naskah.",
      );
      setConvertingIdeaId(null);
    }
  };

  const unconvertedIdeas = ideas.filter((item) => {
    if (item.converted_content_id !== null) return false;
    const q = ideaQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      (item.hook ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      {/* Mode switcher */}
      <div
        role="tablist"
        aria-label="Cara membuat naskah baru"
        className="grid grid-cols-3 rounded-[9px] border border-border bg-canvas p-1"
      >
        {(
          [
            { id: "blank", label: "Naskah kosong", icon: FileTextIcon },
            { id: "template", label: "Template", icon: BookOpenIcon },
            { id: "idea", label: "Dari Kotak Ide", icon: LightbulbIcon },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              disabled={saving || Boolean(convertingIdeaId)}
              onClick={() => {
                setTab(item.id);
                setBannerError(null);
                setFieldErrors({});
              }}
              className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-[7px] px-2 text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? "bg-surface text-ink shadow-xs ring-1 ring-border"
                  : "text-muted hover:text-ink"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {bannerError ? <AlertBanner tone="danger" message={bannerError} /> : null}

      {tab === "blank" ? (
        <form onSubmit={handleCreateBlank} className="space-y-4">
          <InputField
            label="Judul naskah"
            required
            maxLength={160}
            autoFocus
            value={blankTitle}
            onChange={(e) => setBlankTitle(e.target.value)}
            placeholder="Mis. 3 Kesalahan Pemula Saat Rekam Voice-Over"
            error={fieldErrors.title}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField
              label="Format konten"
              value={blankFormat}
              onChange={(e) => setBlankFormat(e.target.value as ContentFormat)}
              options={CONTENT_FORMAT_OPTIONS.map((o) => ({
                value: o.value,
                label: o.label,
              }))}
            />

            <div className="space-y-1.5">
              <span className="block text-sm font-medium text-ink">
                Platform target
              </span>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {PLATFORM_OPTIONS.map((opt) => {
                  const selected = blankPlatforms.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        togglePlatform(blankPlatforms, setBlankPlatforms, opt.value)
                      }
                      className={`h-8 rounded-[7px] border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                        selected
                          ? "border-app-accent bg-app-accent/10 text-app-accent"
                          : "border-border bg-surface text-muted hover:text-ink"
                      }`}
                    >
                      {opt.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <InputField
            label="Tautan referensi (opsional)"
            type="url"
            value={blankRefUrl}
            onChange={(e) => setBlankRefUrl(e.target.value)}
            placeholder="https://..."
            error={fieldErrors.source_reference_url}
          />

          <TextareaField
            label="Catatan awal (opsional)"
            rows={2}
            maxLength={5000}
            value={blankNotes}
            onChange={(e) => setBlankNotes(e.target.value)}
            placeholder="Poin riset singkat atau sudut pandang yang ingin dibahas..."
          />

          <div className="flex justify-end gap-2 border-t border-border pt-4">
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
              {saving ? "Membuka editor..." : "Buat & buka editor"}
            </Button>
          </div>
        </form>
      ) : tab === "template" ? (
        <form onSubmit={handleCreateFromTemplate} className="space-y-4">
          <div className="space-y-2">
            <span className="block text-sm font-medium text-ink">
              Pilih struktur template
            </span>
            <div className="grid gap-2 sm:grid-cols-2">
              {SCRIPT_TEMPLATES.map((tpl) => {
                const selected = tpl.id === selectedTemplate.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleSelectTemplate(tpl)}
                    className={`rounded-[9px] border p-3 text-left transition-colors cursor-pointer ${
                      selected
                        ? "border-app-accent bg-app-accent/[0.05] ring-1 ring-app-accent/25"
                        : "border-border bg-surface hover:border-ink/25 hover:bg-canvas/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink">
                        {tpl.name}
                      </span>
                      <span className="text-[11px] text-muted tabular-nums">
                        {tpl.scenes.length} scene · {tpl.estimatedLengthLabel}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted">
                      {tpl.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <InputField
            label="Judul naskah Anda"
            required
            maxLength={160}
            value={templateTitle}
            onChange={(e) => setTemplateTitle(e.target.value)}
            placeholder={`Mis. ${selectedTemplate.name}: ...`}
            error={fieldErrors.template_title}
          />

          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-ink">
              Platform target
            </span>
            <div className="flex flex-wrap gap-1.5">
              {PLATFORM_OPTIONS.map((opt) => {
                const selected = templatePlatforms.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      togglePlatform(
                        templatePlatforms,
                        setTemplatePlatforms,
                        opt.value,
                      )
                    }
                    className={`h-8 rounded-[7px] border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? "border-app-accent bg-app-accent/10 text-app-accent"
                        : "border-border bg-surface text-muted hover:text-ink"
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-xs text-muted">
            Template mengisi kerangka <span className="font-medium text-ink">Hook, Narasi, CTA</span>, dan{" "}
            <span className="font-medium text-ink">{selectedTemplate.scenes.length} scene storyboard</span>{" "}
            yang siap Anda ubah sepenuhnya di editor.
          </p>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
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
              {saving ? "Menyiapkan template..." : "Gunakan template"}
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={ideaQuery}
              onChange={(e) => setIdeaQuery(e.target.value)}
              placeholder="Cari ide yang belum masuk produksi..."
              className="h-9 w-full rounded-[8px] border border-border bg-surface pr-3 pl-9 text-sm text-ink placeholder:text-muted/70 focus:border-app-accent focus:outline-none"
            />
          </div>

          {!ideasLoaded ? (
            <p className="py-6 text-center text-xs text-muted">
              Memuat daftar ide dari Kotak Ide...
            </p>
          ) : unconvertedIdeas.length === 0 ? (
            <div className="rounded-[9px] border border-border bg-canvas/60 px-4 py-6 text-center">
              <p className="text-sm font-medium text-ink">
                {ideas.length === 0
                  ? "Belum ada ide tersimpan di Kotak Ide"
                  : "Semua ide aktif sudah masuk produksi"}
              </p>
              <p className="mt-1 text-xs text-muted">
                Tangkap ide baru terlebih dahulu atau buat naskah kosong langsung.
              </p>
              <div className="mt-3 flex justify-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setTab("blank")}
                >
                  Naskah kosong
                </Button>
                <Link
                  href={`/app/${workspaceId}/ideas`}
                  onClick={onClose}
                  className="inline-flex h-8 items-center rounded-[8px] border border-border bg-surface px-3 text-xs font-medium text-ink hover:bg-canvas"
                >
                  Buka Kotak Ide
                </Link>
              </div>
            </div>
          ) : (
            <ul className="max-h-[320px] divide-y divide-border overflow-y-auto rounded-[9px] border border-border bg-surface">
              {unconvertedIdeas.map((idea) => {
                const busy = convertingIdeaId === idea.id;
                return (
                  <li
                    key={idea.id}
                    className="flex items-start justify-between gap-3 px-3.5 py-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-sm font-semibold text-ink">
                        {idea.title}
                      </p>
                      {idea.hook ? (
                        <p className="line-clamp-1 text-xs text-muted">
                          Hook: {idea.hook}
                        </p>
                      ) : null}
                      <p className="text-[11px] text-muted">
                        {CONTENT_FORMAT_LABELS[idea.format] ?? idea.format}
                        {idea.platform
                          ? ` · ${IDEA_PLATFORM_LABELS[idea.platform] ?? idea.platform}`
                          : ""}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={Boolean(convertingIdeaId)}
                      onClick={() => void handleStartFromIdea(idea)}
                    >
                      {busy ? "Membuka..." : "Tulis naskah"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}

          <p className="text-xs text-muted">
            Relasi ke ide sumber di Kotak Ide tetap terjaga dan hook awal disalin otomatis ke editor naskah.
          </p>
        </div>
      )}
    </div>
  );
}

export function ScriptCreateModal({
  open,
  onClose,
  ...rest
}: ScriptCreateModalProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Naskah Baru"
      description="Mulai dari kanvas kosong, pilih template struktur, atau lanjutkan ide dari Kotak Ide."
      maxWidthClass="max-w-xl"
    >
      {open ? (
        <ScriptCreateModalBody
          key={`${rest.initialTab ?? "blank"}-${rest.initialTemplateId ?? "default"}`}
          onClose={onClose}
          {...rest}
        />
      ) : null}
    </ModalDialog>
  );
}
