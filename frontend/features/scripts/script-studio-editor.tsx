"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BookOpenIcon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FileTextIcon,
  LayoutListIcon,
  LightbulbIcon,
} from "@/components/ui/icons";
import { StatusBadge } from "@/components/ui/status-badge";
import { PlatformTag } from "@/features/calendar/platform-badge";
import {
  getContent,
  getContentScript,
  saveContentScript,
  transitionContentStage,
  updateContent,
} from "@/lib/api/client";
import {
  ApiClientError,
  type AssetItem,
  type ContentItem,
  type ScriptDetail,
  type ScriptSceneInput,
  type WorkspaceSummary,
} from "@/lib/api/types";
import {
  CONTENT_FORMAT_LABELS,
  CONTENT_STAGE_LABELS,
  CONTENT_STAGE_TONES,
  formatDateTimeInTimezone,
} from "@/lib/production-meta";
import {
  READING_SPEED_PRESETS,
  SCRIPT_TEMPLATES,
  buildMarkdownScript,
  buildPlainTextScript,
  countWords,
  estimateReadingSeconds,
  formatDurationCompact,
  getServerReadingWpm,
  readReadingWpm,
  sanitizeExportFilename,
  subscribeReadingWpm,
  triggerFileDownload,
  wpmStorageKey,
  writeReadingWpm,
  type ScriptTemplate,
} from "./script-templates";
import {
  StoryboardWorkspace,
  type StoryboardSceneDraft,
} from "./storyboard-workspace";

type StudioTab = "script" | "storyboard";

interface ScriptDraft {
  hook: string;
  body: string;
  cta: string;
  scenes: StoryboardSceneDraft[];
}

interface ContentMetaDraft {
  title: string;
  notes: string;
  referenceUrl: string;
}

interface ScriptStudioEditorProps {
  userId: string;
  workspace: WorkspaceSummary;
  initialContent: ContentItem;
  initialScript: ScriptDetail;
  initialAssets: AssetItem[];
}

function toScriptDraft(script: ScriptDetail): ScriptDraft {
  return {
    hook: script.hook ?? "",
    body: script.body ?? "",
    cta: script.cta ?? "",
    scenes: (script.scenes ?? []).map((scene, index) => ({
      clientKey: scene.id || `scene-${index}`,
      title: scene.title ?? "",
      narration: scene.narration ?? "",
      visual: scene.visual ?? "",
      sfxNotes: scene.sfx_notes ?? "",
      durationText:
        scene.duration_seconds !== null && scene.duration_seconds !== undefined
          ? String(scene.duration_seconds)
          : "",
      assetId: scene.asset_id ?? null,
    })),
  };
}

function toMetaDraft(content: ContentItem): ContentMetaDraft {
  return {
    title: content.title ?? "",
    notes: content.notes ?? "",
    referenceUrl: content.source_reference_url ?? "",
  };
}

function normalizeDurationForSig(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) {
    return String(Number.parseInt(trimmed, 10));
  }
  return trimmed;
}

function serializeScriptDraft(draft: ScriptDraft): string {
  return JSON.stringify({
    hook: draft.hook,
    body: draft.body,
    cta: draft.cta,
    scenes: draft.scenes.map((scene) => ({
      title: scene.title.trim(),
      narration: scene.narration,
      visual: scene.visual,
      sfxNotes: scene.sfxNotes.trim(),
      durationText: normalizeDurationForSig(scene.durationText),
      assetId: scene.assetId,
    })),
  });
}

function serializeMetaDraft(meta: ContentMetaDraft): string {
  return JSON.stringify({
    title: meta.title.trim(),
    notes: meta.notes.trim(),
    referenceUrl: meta.referenceUrl.trim(),
  });
}

function isSafeHttpUrl(url: string): boolean {
  return /^https?:\/\/\S+$/i.test(url.trim());
}

export function ScriptStudioEditor({
  userId,
  workspace,
  initialContent,
  initialScript,
  initialAssets,
}: ScriptStudioEditorProps) {
  const router = useRouter();
  const canEdit =
    (workspace.role === "owner" || workspace.role === "editor") &&
    initialContent.archived_at === null;

  const wpmKey = wpmStorageKey(userId);
  const subscribeWpm = useCallback(
    (cb: () => void) => subscribeReadingWpm(wpmKey, cb),
    [wpmKey],
  );
  const getWpmSnapshot = useCallback(() => readReadingWpm(wpmKey), [wpmKey]);
  const readingWpm = useSyncExternalStore(
    subscribeWpm,
    getWpmSnapshot,
    getServerReadingWpm,
  );

  const [activeTab, setActiveTab] = useState<StudioTab>("script");
  const [savedContent, setSavedContent] = useState<ContentItem>(initialContent);
  const [savedScript, setSavedScript] = useState<ScriptDetail>(initialScript);
  const [metaDraft, setMetaDraft] = useState<ContentMetaDraft>(() =>
    toMetaDraft(initialContent),
  );
  const [scriptDraft, setScriptDraft] = useState<ScriptDraft>(() =>
    toScriptDraft(initialScript),
  );
  const [nextSceneCounter, setNextSceneCounter] = useState(
    (initialScript.scenes?.length ?? 0) + 1,
  );

  // Save & workflow states
  const [saving, setSaving] = useState(false);
  const [saveModeLabel, setSaveModeLabel] = useState<"auto" | "manual">("auto");
  const [autosavePaused, setAutosavePaused] = useState(false);
  const [versionConflict, setVersionConflict] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [pendingTemplate, setPendingTemplate] =
    useState<ScriptTemplate | null>(null);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{
    tone: "success" | "danger" | "warning" | "info";
    message: string;
  } | null>(null);

  const savingRef = useRef(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  // Dirty checks
  const savedScriptSig = useMemo(
    () => serializeScriptDraft(toScriptDraft(savedScript)),
    [savedScript],
  );
  const currentScriptSig = useMemo(
    () => serializeScriptDraft(scriptDraft),
    [scriptDraft],
  );
  const scriptDirty = savedScriptSig !== currentScriptSig;

  const savedMetaSig = useMemo(
    () => serializeMetaDraft(toMetaDraft(savedContent)),
    [savedContent],
  );
  const currentMetaSig = useMemo(
    () => serializeMetaDraft(metaDraft),
    [metaDraft],
  );
  const metaDirty = savedMetaSig !== currentMetaSig;
  const isDirty = scriptDirty || metaDirty;

  // Live metrics
  const scriptWordCount = useMemo(
    () => countWords(scriptDraft.hook, scriptDraft.body, scriptDraft.cta),
    [scriptDraft.hook, scriptDraft.body, scriptDraft.cta],
  );
  const sceneNarrationWords = useMemo(
    () =>
      scriptDraft.scenes.reduce(
        (sum, scene) => sum + countWords(scene.narration),
        0,
      ),
    [scriptDraft.scenes],
  );
  const effectiveWordCount =
    scriptWordCount > 0 ? scriptWordCount : sceneNarrationWords;
  const readingSeconds = useMemo(
    () => estimateReadingSeconds(effectiveWordCount, readingWpm),
    [effectiveWordCount, readingWpm],
  );
  const storyboardSeconds = useMemo(
    () =>
      scriptDraft.scenes.reduce((sum, scene) => {
        const parsed = Number.parseInt(scene.durationText.trim(), 10);
        return Number.isFinite(parsed) && parsed > 0 ? sum + parsed : sum;
      }, 0),
    [scriptDraft.scenes],
  );

  // Validation builder (shared by manual save, autosave, and Ready for Production)
  const validateBeforeSave = useCallback((): {
    valid: boolean;
    errors: Record<string, string>;
    scenesPayload: ScriptSceneInput[];
  } => {
    const errors: Record<string, string> = {};

    if (!metaDraft.title.trim()) {
      errors.title = "Judul konten wajib diisi.";
    } else if (metaDraft.title.trim().length > 160) {
      errors.title = "Judul konten maksimal 160 karakter.";
    }
    if (metaDraft.notes.length > 5000) {
      errors.notes = "Catatan maksimal 5.000 karakter.";
    }
    const trimmedRef = metaDraft.referenceUrl.trim();
    if (trimmedRef && !isSafeHttpUrl(trimmedRef)) {
      errors.source_reference_url =
        "Tautan referensi harus diawali http:// atau https://.";
    }
    if (scriptDraft.hook.length > 2000) {
      errors.hook = "Hook maksimal 2.000 karakter.";
    }
    if (scriptDraft.body.length > 50000) {
      errors.body = "Narasi utama maksimal 50.000 karakter.";
    }
    if (scriptDraft.cta.length > 1000) {
      errors.cta = "CTA maksimal 1.000 karakter.";
    }

    const scenesPayload: ScriptSceneInput[] = [];
    for (let i = 0; i < scriptDraft.scenes.length; i += 1) {
      const scene = scriptDraft.scenes[i];
      const durTrimmed = scene.durationText.trim();
      let durationSeconds: number | null = null;
      if (durTrimmed !== "") {
        if (!/^\d+$/.test(durTrimmed)) {
          errors[`scenes.${i}.duration_seconds`] =
            "Durasi harus berupa angka bulat detik (0 atau lebih).";
        } else {
          const parsed = Number.parseInt(durTrimmed, 10);
          if (parsed < 0 || parsed > 36000) {
            errors[`scenes.${i}.duration_seconds`] =
              "Durasi harus antara 0 hingga 36.000 detik.";
          } else {
            durationSeconds = parsed;
          }
        }
      }
      if (scene.title.length > 160) {
        errors[`scenes.${i}.title`] = "Judul scene maksimal 160 karakter.";
      }
      if (scene.narration.length > 5000) {
        errors[`scenes.${i}.narration`] = "Narasi maksimal 5.000 karakter.";
      }
      if (scene.visual.length > 5000) {
        errors[`scenes.${i}.visual`] = "Deskripsi visual maksimal 5.000 karakter.";
      }
      if (scene.sfxNotes.length > 1000) {
        errors[`scenes.${i}.sfx_notes`] = "Catatan SFX maksimal 1.000 karakter.";
      }
      scenesPayload.push({
        title: scene.title.trim(),
        narration: scene.narration,
        visual: scene.visual,
        sfx_notes: scene.sfxNotes.trim(),
        duration_seconds: durationSeconds,
        asset_id: scene.assetId,
      });
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors,
      scenesPayload,
    };
  }, [metaDraft, scriptDraft]);

  const performSave = useCallback(
    async (mode: "auto" | "manual"): Promise<{
      ok: boolean;
      content: ContentItem;
      script: ScriptDetail;
    }> => {
      if (!canEdit || savingRef.current) {
        return { ok: false, content: savedContent, script: savedScript };
      }

      const { valid, errors, scenesPayload } = validateBeforeSave();
      if (!valid) {
        setFieldErrors(errors);
        if (mode === "manual") {
          setFeedback({
            tone: "danger",
            message: "Periksa kembali bidang yang ditandai sebelum menyimpan.",
          });
        }
        return { ok: false, content: savedContent, script: savedScript };
      }

      setFieldErrors({});
      setSaveModeLabel(mode);
      setSaving(true);
      savingRef.current = true;
      setVersionConflict(false);
      if (mode === "manual") {
        setFeedback(null);
      }

      let latestContent = savedContent;
      let latestScript = savedScript;

      try {
        if (metaDirty) {
          latestContent = await updateContent(workspace.id, savedContent.id, {
            title: metaDraft.title.trim(),
            notes: metaDraft.notes.trim() || null,
            source_reference_url: metaDraft.referenceUrl.trim() || null,
            version: savedContent.version,
          });
          setSavedContent(latestContent);
        }

        if (scriptDirty) {
          latestScript = await saveContentScript(workspace.id, savedContent.id, {
            hook: scriptDraft.hook,
            body: scriptDraft.body,
            cta: scriptDraft.cta,
            version: savedScript.version,
            scenes: scenesPayload,
          });
          setSavedScript(latestScript);
        }

        setAutosavePaused(false);
        if (mode === "manual") {
          setFeedback({
            tone: "success",
            message: `Naskah tersimpan (versi ${latestScript.version}).`,
          });
        }
        return { ok: true, content: latestContent, script: latestScript };
      } catch (err) {
        setAutosavePaused(true);
        if (err instanceof ApiClientError) {
          if (err.fields) {
            const mapped: Record<string, string> = {};
            for (const [k, msgs] of Object.entries(err.fields)) {
              if (msgs.length > 0) mapped[k] = msgs[0];
            }
            setFieldErrors(mapped);
          }
          if (err.code === "VERSION_CONFLICT") {
            setVersionConflict(true);
            setFeedback({
              tone: "warning",
              message: `${err.message} Draf lokal Anda tetap dipertahankan di layar.`,
            });
          } else {
            setFeedback({
              tone: "danger",
              message: `${err.message} Draf lokal Anda tetap aman.`,
            });
          }
        } else {
          setFeedback({
            tone: "danger",
            message:
              "Gagal menyimpan karena gangguan koneksi. Draf lokal Anda tetap aman — klik Coba simpan lagi.",
          });
        }
        return { ok: false, content: latestContent, script: latestScript };
      } finally {
        setSaving(false);
        savingRef.current = false;
      }
    },
    [
      canEdit,
      metaDirty,
      metaDraft,
      savedContent,
      savedScript,
      scriptDirty,
      scriptDraft,
      validateBeforeSave,
      workspace.id,
    ],
  );

  // Debounced autosave (1800ms after user stops typing)
  useEffect(() => {
    if (!canEdit || !isDirty || autosavePaused || versionConflict || saving) {
      return;
    }
    const timer = window.setTimeout(() => {
      void performSave("auto");
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [canEdit, isDirty, autosavePaused, versionConflict, saving, performSave]);

  // Ctrl+S / Cmd+S manual save shortcut
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (canEdit && isDirty) {
          void performSave("manual");
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canEdit, isDirty, performSave]);

  // Unsaved change browser unload guard
  useEffect(() => {
    if (!isDirty && !saving) {
      return;
    }
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty, saving]);

  // Close export dropdown on outside click
  useEffect(() => {
    if (!exportMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(event.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [exportMenuOpen]);

  const handleReloadFromServer = async () => {
    setReloading(true);
    try {
      const [latestContent, latestScript] = await Promise.all([
        getContent(workspace.id, savedContent.id),
        getContentScript(workspace.id, savedContent.id),
      ]);
      setSavedContent(latestContent);
      setMetaDraft(toMetaDraft(latestContent));
      setSavedScript(latestScript);
      setScriptDraft(toScriptDraft(latestScript));
      setFieldErrors({});
      setVersionConflict(false);
      setAutosavePaused(false);
      setFeedback({
        tone: "success",
        message: `Versi terbaru dari server (naskah v${latestScript.version}) berhasil dimuat.`,
      });
    } catch (err) {
      setFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal memuat versi terbaru dari server.",
      });
    } finally {
      setReloading(false);
    }
  };

  // "Siap produksi" workflow: save script cleanly, then run valid backend stage transition
  const handleReadyForProduction = async () => {
    if (!canEdit || transitioning) return;
    setFeedback(null);
    setTransitioning(true);

    try {
      let currentContent = savedContent;
      if (isDirty) {
        const saved = await performSave("manual");
        if (!saved.ok) {
          setTransitioning(false);
          return;
        }
        currentContent = saved.content;
      }

      if (currentContent.stage === "draft") {
        currentContent = await transitionContentStage(
          workspace.id,
          currentContent.id,
          { stage: "scripting", version: currentContent.version },
        );
        setSavedContent(currentContent);
      }

      if (currentContent.stage === "scripting") {
        currentContent = await transitionContentStage(
          workspace.id,
          currentContent.id,
          { stage: "production", version: currentContent.version },
        );
        setSavedContent(currentContent);
      }

      setFeedback({
        tone: "success",
        message:
          "Naskah tersimpan dan konten dipindahkan ke tahap Produksi. Anda tetap dapat mengedit naskah ini kapan saja.",
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal memindahkan konten ke tahap Produksi.",
      });
    } finally {
      setTransitioning(false);
    }
  };

  const buildExportData = () => ({
    title: metaDraft.title,
    hook: scriptDraft.hook,
    body: scriptDraft.body,
    cta: scriptDraft.cta,
    notes: metaDraft.notes,
    referenceUrl: metaDraft.referenceUrl,
    scenes: scriptDraft.scenes.map((scene) => {
      const parsed = Number.parseInt(scene.durationText.trim(), 10);
      return {
        title: scene.title,
        durationSeconds:
          scene.durationText.trim() !== "" && Number.isFinite(parsed)
            ? parsed
            : null,
        visual: scene.visual,
        narration: scene.narration,
        sfxNotes: scene.sfxNotes,
      };
    }),
  });

  const handleCopyScript = async () => {
    const text = buildPlainTextScript(buildExportData());
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setFeedback({
        tone: "warning",
        message:
          "Browser menolak akses clipboard otomatis. Gunakan tombol Ekspor (.txt / .md).",
      });
    }
  };

  const handleExport = (format: "txt" | "md") => {
    const data = buildExportData();
    const content =
      format === "md" ? buildMarkdownScript(data) : buildPlainTextScript(data);
    const filename = sanitizeExportFilename(metaDraft.title, format);
    triggerFileDownload(
      filename,
      content,
      format === "md"
        ? "text/markdown;charset=utf-8"
        : "text/plain;charset=utf-8",
    );
    setExportMenuOpen(false);
  };

  const applyTemplateNow = (template: ScriptTemplate) => {
    const baseKey = nextSceneCounter;
    setNextSceneCounter((prev) => prev + template.scenes.length + 1);
    setScriptDraft({
      hook: template.hook,
      body: template.body,
      cta: template.cta,
      scenes: template.scenes.map((sc, idx) => ({
        clientKey: `tpl-${baseKey + idx}`,
        title: sc.title,
        narration: sc.narration,
        visual: sc.visual,
        sfxNotes: sc.sfx_notes,
        durationText: String(sc.duration_seconds),
        assetId: null,
      })),
    });
    setAutosavePaused(false);
    setPendingTemplate(null);
    setTemplatePickerOpen(false);
    setFeedback({
      tone: "info",
      message: `Struktur template "${template.name}" diterapkan. Silakan sesuaikan isinya sesuai konten Anda.`,
    });
  };

  const requestApplyTemplate = (template: ScriptTemplate) => {
    const hasExistingText =
      scriptDraft.hook.trim() !== "" ||
      scriptDraft.body.trim() !== "" ||
      scriptDraft.cta.trim() !== "" ||
      scriptDraft.scenes.length > 0;

    if (hasExistingText) {
      setPendingTemplate(template);
    } else {
      applyTemplateNow(template);
    }
  };

  // Scene mutations
  const addScene = () => {
    if (!canEdit || scriptDraft.scenes.length >= 100) return;
    const key = `scene-new-${nextSceneCounter}`;
    setNextSceneCounter((prev) => prev + 1);
    setAutosavePaused(false);
    setScriptDraft((prev) => ({
      ...prev,
      scenes: [
        ...prev.scenes,
        {
          clientKey: key,
          title: "",
          narration: "",
          visual: "",
          sfxNotes: "",
          durationText: "",
          assetId: null,
        },
      ],
    }));
  };

  const updateScene = (
    clientKey: string,
    patch: Partial<Omit<StoryboardSceneDraft, "clientKey">>,
  ) => {
    setAutosavePaused(false);
    setScriptDraft((prev) => ({
      ...prev,
      scenes: prev.scenes.map((scene) =>
        scene.clientKey === clientKey ? { ...scene, ...patch } : scene,
      ),
    }));
  };

  const duplicateScene = (index: number) => {
    if (!canEdit || scriptDraft.scenes.length >= 100) return;
    const source = scriptDraft.scenes[index];
    if (!source) return;
    const key = `scene-dup-${nextSceneCounter}`;
    setNextSceneCounter((prev) => prev + 1);
    setAutosavePaused(false);
    setScriptDraft((prev) => {
      const next = [...prev.scenes];
      next.splice(index + 1, 0, {
        ...source,
        clientKey: key,
        title: source.title ? `${source.title} (Salinan)` : "",
      });
      return { ...prev, scenes: next };
    });
  };

  const removeScene = (clientKey: string) => {
    setAutosavePaused(false);
    setScriptDraft((prev) => ({
      ...prev,
      scenes: prev.scenes.filter((s) => s.clientKey !== clientKey),
    }));
  };

  const moveScene = (fromIndex: number, toIndex: number) => {
    if (
      toIndex < 0 ||
      toIndex >= scriptDraft.scenes.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    setAutosavePaused(false);
    setScriptDraft((prev) => {
      const next = [...prev.scenes];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return { ...prev, scenes: next };
    });
  };

  const handleBackClick = () => {
    if (isDirty && canEdit) {
      setLeaveConfirmOpen(true);
    } else {
      router.push(`/app/${workspace.id}/scripts`);
    }
  };

  const canAdvanceToProduction =
    canEdit &&
    (savedContent.stage === "draft" || savedContent.stage === "scripting");

  return (
    <div className="space-y-4">
      {/* Compact Sticky Writing Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleBackClick}
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-canvas cursor-pointer"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            <span>Studio Naskah</span>
          </button>

          <StatusBadge
            tone={CONTENT_STAGE_TONES[savedContent.stage]}
            label={CONTENT_STAGE_LABELS[savedContent.stage]}
          />

          {/* Live save status */}
          <span className="inline-flex items-center gap-1.5 text-xs text-muted">
            {saving ? (
              <>
                <span className="h-2 w-2 animate-pulse rounded-full bg-app-accent" />
                <span>
                  {saveModeLabel === "auto"
                    ? "Menyimpan otomatis..."
                    : "Menyimpan..."}
                </span>
              </>
            ) : versionConflict ? (
              <>
                <span className="h-2 w-2 rounded-full bg-warning" />
                <span className="font-medium text-warning">Konflik versi</span>
              </>
            ) : autosavePaused && isDirty ? (
              <>
                <span className="h-2 w-2 rounded-full bg-danger" />
                <span className="font-medium text-danger">Gagal menyimpan</span>
              </>
            ) : isDirty ? (
              <>
                <span className="h-2 w-2 rounded-full bg-warning" />
                <span>Belum disimpan</span>
              </>
            ) : savedScript.version > 0 ? (
              <>
                <span className="h-2 w-2 rounded-full bg-success" />
                <span className="tabular-nums">
                  Tersimpan · v{savedScript.version}
                  {savedScript.updated_at
                    ? ` (${formatDateTimeInTimezone(savedScript.updated_at, workspace.timezone)})`
                    : ""}
                </span>
              </>
            ) : (
              <span>Draf baru</span>
            )}
          </span>
        </div>

        {/* Right utility & workflow actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopyScript()}
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-canvas cursor-pointer"
          >
            {copied ? (
              <>
                <CheckIcon className="h-3.5 w-3.5 text-success" />
                <span className="text-success">Tersalin</span>
              </>
            ) : (
              <>
                <CopyIcon className="h-3.5 w-3.5 text-muted" />
                <span>Salin</span>
              </>
            )}
          </button>

          {/* Export dropdown (.txt / .md) */}
          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              aria-expanded={exportMenuOpen}
              onClick={() => setExportMenuOpen((prev) => !prev)}
              className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-canvas cursor-pointer"
            >
              <DownloadIcon className="h-3.5 w-3.5 text-muted" />
              <span>Ekspor</span>
              <ChevronDownIcon className="h-3 w-3 text-muted" />
            </button>
            {exportMenuOpen ? (
              <div className="absolute right-0 z-30 mt-1.5 w-44 overflow-hidden rounded-[9px] border border-border bg-surface py-1 shadow-md">
                <button
                  type="button"
                  onClick={() => handleExport("txt")}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-ink hover:bg-canvas cursor-pointer"
                >
                  <span>Teks polos (.txt)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExport("md")}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-ink hover:bg-canvas cursor-pointer"
                >
                  <span>Markdown (.md)</span>
                </button>
              </div>
            ) : null}
          </div>

          {canEdit ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={saving || !isDirty}
              onClick={() => void performSave("manual")}
            >
              {saving ? "Menyimpan..." : "Simpan"}
            </Button>
          ) : null}

          {canAdvanceToProduction ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={saving || transitioning}
              onClick={() => void handleReadyForProduction()}
            >
              <span>
                {transitioning ? "Memindahkan..." : "Siap produksi"}
              </span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Button>
          ) : (
            <Link
              href={`/app/${workspace.id}/content/${savedContent.id}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-canvas hover:text-app-accent"
            >
              <ExternalLinkIcon className="h-3.5 w-3.5" />
              <span>Detail Konten</span>
            </Link>
          )}
        </div>
      </div>

      {savedContent.archived_at !== null ? (
        <AlertBanner
          tone="info"
          message="Konten ini sedang berada di arsip. Editor dibuka dalam mode baca saja — pulihkan dari Detail Konten untuk mengedit kembali."
        />
      ) : null}

      {/* Feedback & Failure Recovery Bar */}
      {feedback ? (
        <div className="space-y-2">
          <AlertBanner tone={feedback.tone} message={feedback.message} />
          {feedback.tone !== "success" && feedback.tone !== "info" && canEdit ? (
            <div className="flex flex-wrap items-center gap-2">
              {!versionConflict ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={saving}
                  onClick={() => void performSave("manual")}
                >
                  Coba simpan lagi
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={reloading}
                  onClick={() => void handleReloadFromServer()}
                >
                  {reloading ? "Memuat..." : "Muat versi terbaru dari server"}
                </Button>
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Clean Tab Switcher (Naskah | Storyboard) + Template Action */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Workspace Studio Naskah"
          className="inline-flex rounded-[9px] border border-border bg-surface p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "script"}
            onClick={() => setActiveTab("script")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-[7px] px-3 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === "script"
                ? "bg-app-accent/12 text-app-accent"
                : "text-muted hover:text-ink"
            }`}
          >
            <FileTextIcon className="h-3.5 w-3.5" />
            <span>Naskah</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "storyboard"}
            onClick={() => setActiveTab("storyboard")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-[7px] px-3 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === "storyboard"
                ? "bg-app-accent/12 text-app-accent"
                : "text-muted hover:text-ink"
            }`}
          >
            <LayoutListIcon className="h-3.5 w-3.5" />
            <span>Storyboard</span>
            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-canvas px-1 text-[10px] font-semibold text-ink ring-1 ring-border tabular-nums">
              {scriptDraft.scenes.length}
            </span>
          </button>
        </div>

        {canEdit ? (
          <button
            type="button"
            onClick={() => setTemplatePickerOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-border bg-surface px-2.5 text-xs font-medium text-muted transition-colors hover:bg-canvas hover:text-ink cursor-pointer"
          >
            <BookOpenIcon className="h-3.5 w-3.5" />
            <span>Template struktur</span>
          </button>
        ) : null}
      </div>

      {/* Main Content Area */}
      {activeTab === "script" ? (
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start">
          {/* Distraction-Free Document Canvas */}
          <div className="min-w-0 flex-1">
            <div className="mx-auto max-w-[780px] rounded-[12px] border border-border bg-surface px-5 py-6 sm:px-8 sm:py-7">
              {/* Editable Content Title */}
              <div className="space-y-1">
                <label className="sr-only" htmlFor="script-content-title">
                  Judul konten
                </label>
                <input
                  id="script-content-title"
                  type="text"
                  maxLength={160}
                  disabled={!canEdit}
                  value={metaDraft.title}
                  onChange={(e) => {
                    setAutosavePaused(false);
                    setMetaDraft((prev) => ({ ...prev, title: e.target.value }));
                  }}
                  placeholder="Judul naskah konten..."
                  className="w-full bg-transparent text-2xl font-semibold tracking-tight text-ink placeholder:text-muted/50 focus:outline-none sm:text-[26px] disabled:text-muted"
                />
                {fieldErrors.title ? (
                  <p role="alert" className="text-xs font-medium text-danger">
                    {fieldErrors.title}
                  </p>
                ) : null}
              </div>

              {/* Real Live Writing Metrics + Adjustable Reading Speed */}
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-border/80 py-2.5 text-xs text-muted">
                <span className="font-medium text-ink tabular-nums">
                  {effectiveWordCount.toLocaleString("id-ID")} kata
                </span>

                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <ClockIcon className="h-3.5 w-3.5" />
                  <span>
                    Estimasi baca:{" "}
                    <span className="font-medium text-ink">
                      {readingSeconds > 0
                        ? formatDurationCompact(readingSeconds)
                        : "0 dtk"}
                    </span>
                  </span>
                </span>

                <label className="inline-flex items-center gap-1.5">
                  <span className="sr-only">Kecepatan baca</span>
                  <select
                    aria-label="Kecepatan baca (kata per menit)"
                    value={readingWpm}
                    onChange={(e) =>
                      writeReadingWpm(wpmKey, Number.parseInt(e.target.value, 10))
                    }
                    className="h-7 rounded-[6px] border border-border bg-canvas px-2 text-[11px] font-medium text-ink"
                  >
                    {READING_SPEED_PRESETS.map((preset) => (
                      <option key={preset.wpm} value={preset.wpm}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </label>

                {storyboardSeconds > 0 ? (
                  <button
                    type="button"
                    onClick={() => setActiveTab("storyboard")}
                    className="inline-flex items-center gap-1 font-medium text-app-accent hover:underline tabular-nums cursor-pointer"
                  >
                    <LayoutListIcon className="h-3.5 w-3.5" />
                    <span>
                      Storyboard: {formatDurationCompact(storyboardSeconds)}
                    </span>
                  </button>
                ) : null}
              </div>

              {/* Clean Writing Sections (No fake rich-text toolbar) */}
              <div className="mt-6 space-y-6">
                {/* 1. Hook */}
                <section className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="script-hook"
                      className="text-xs font-semibold uppercase tracking-wider text-muted"
                    >
                      Hook (3 detik pertama)
                    </label>
                    <span className="text-[11px] text-muted tabular-nums">
                      {countWords(scriptDraft.hook)} kata ·{" "}
                      {scriptDraft.hook.length}/2.000
                    </span>
                  </div>
                  <textarea
                    id="script-hook"
                    rows={3}
                    maxLength={2000}
                    disabled={!canEdit}
                    value={scriptDraft.hook}
                    onChange={(e) => {
                      setAutosavePaused(false);
                      setScriptDraft((prev) => ({
                        ...prev,
                        hook: e.target.value,
                      }));
                    }}
                    placeholder="Kalimat pembuka yang langsung menarik perhatian penonton dalam 3 detik pertama..."
                    className="w-full resize-y rounded-[9px] border border-border bg-canvas/35 px-3.5 py-2.5 text-[15px] leading-relaxed text-ink placeholder:text-muted/60 focus:border-app-accent focus:bg-surface focus:outline-none disabled:text-muted"
                  />
                  {fieldErrors.hook ? (
                    <p role="alert" className="text-xs font-medium text-danger">
                      {fieldErrors.hook}
                    </p>
                  ) : null}
                </section>

                {/* 2. Main Narration */}
                <section className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="script-body"
                      className="text-xs font-semibold uppercase tracking-wider text-muted"
                    >
                      Narasi Utama
                    </label>
                    <span className="text-[11px] text-muted tabular-nums">
                      {countWords(scriptDraft.body)} kata ·{" "}
                      {scriptDraft.body.length.toLocaleString("id-ID")}/50.000
                    </span>
                  </div>
                  <textarea
                    id="script-body"
                    rows={12}
                    maxLength={50000}
                    disabled={!canEdit}
                    value={scriptDraft.body}
                    onChange={(e) => {
                      setAutosavePaused(false);
                      setScriptDraft((prev) => ({
                        ...prev,
                        body: e.target.value,
                      }));
                    }}
                    placeholder="Tulis alur cerita, poin edukasi, atau naskah narasi utama secara fokus di sini. Teks disimpan sebagai plain text / Markdown yang aman..."
                    className="min-h-[260px] w-full resize-y rounded-[9px] border border-border bg-canvas/35 px-3.5 py-3 text-[15px] leading-7 text-ink placeholder:text-muted/60 focus:border-app-accent focus:bg-surface focus:outline-none disabled:text-muted"
                  />
                  {fieldErrors.body ? (
                    <p role="alert" className="text-xs font-medium text-danger">
                      {fieldErrors.body}
                    </p>
                  ) : null}
                </section>

                {/* 3. Call to Action */}
                <section className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="script-cta"
                      className="text-xs font-semibold uppercase tracking-wider text-muted"
                    >
                      Call to Action (CTA)
                    </label>
                    <span className="text-[11px] text-muted tabular-nums">
                      {countWords(scriptDraft.cta)} kata ·{" "}
                      {scriptDraft.cta.length}/1.000
                    </span>
                  </div>
                  <textarea
                    id="script-cta"
                    rows={3}
                    maxLength={1000}
                    disabled={!canEdit}
                    value={scriptDraft.cta}
                    onChange={(e) => {
                      setAutosavePaused(false);
                      setScriptDraft((prev) => ({
                        ...prev,
                        cta: e.target.value,
                      }));
                    }}
                    placeholder="Ajakan penutup yang jelas, misalnya simpan video, tulis komentar, atau lanjut ke bagian berikutnya..."
                    className="w-full resize-y rounded-[9px] border border-border bg-canvas/35 px-3.5 py-2.5 text-[15px] leading-relaxed text-ink placeholder:text-muted/60 focus:border-app-accent focus:bg-surface focus:outline-none disabled:text-muted"
                  />
                  {fieldErrors.cta ? (
                    <p role="alert" className="text-xs font-medium text-danger">
                      {fieldErrors.cta}
                    </p>
                  ) : null}
                </section>
              </div>
            </div>
          </div>

          {/* Slim Notes, References & Context Rail */}
          <aside
            aria-label="Catatan dan referensi naskah"
            className="w-full shrink-0 space-y-4 xl:sticky xl:top-[76px] xl:w-[304px]"
          >
            <div className="rounded-[12px] border border-border bg-surface p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-ink">
                  Catatan &amp; Referensi
                </h2>
                <Link
                  href={`/app/${workspace.id}/content/${savedContent.id}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-app-accent hover:underline"
                >
                  <span>Detail konten</span>
                  <ExternalLinkIcon className="h-3 w-3" />
                </Link>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="script-meta-notes"
                  className="block text-xs font-medium text-muted"
                >
                  Catatan riset &amp; produksi
                </label>
                <textarea
                  id="script-meta-notes"
                  rows={5}
                  maxLength={5000}
                  disabled={!canEdit}
                  value={metaDraft.notes}
                  onChange={(e) => {
                    setAutosavePaused(false);
                    setMetaDraft((prev) => ({ ...prev, notes: e.target.value }));
                  }}
                  placeholder="Catat sumber data, referensi gaya editing, atau pengingat saat rekaman..."
                  className="w-full resize-y rounded-[8px] border border-border bg-canvas/40 px-3 py-2 text-xs leading-relaxed text-ink placeholder:text-muted/65 focus:border-app-accent focus:bg-surface focus:outline-none disabled:text-muted"
                />
                {fieldErrors.notes ? (
                  <p role="alert" className="text-xs font-medium text-danger">
                    {fieldErrors.notes}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="script-meta-ref"
                  className="block text-xs font-medium text-muted"
                >
                  Tautan referensi
                </label>
                <input
                  id="script-meta-ref"
                  type="url"
                  maxLength={2048}
                  disabled={!canEdit}
                  value={metaDraft.referenceUrl}
                  onChange={(e) => {
                    setAutosavePaused(false);
                    setMetaDraft((prev) => ({
                      ...prev,
                      referenceUrl: e.target.value,
                    }));
                  }}
                  placeholder="https://..."
                  className="h-9 w-full rounded-[8px] border border-border bg-canvas/40 px-3 text-xs text-ink placeholder:text-muted/65 focus:border-app-accent focus:bg-surface focus:outline-none disabled:text-muted"
                />
                {fieldErrors.source_reference_url ? (
                  <p role="alert" className="text-xs font-medium text-danger">
                    {fieldErrors.source_reference_url}
                  </p>
                ) : metaDraft.referenceUrl.trim() &&
                  isSafeHttpUrl(metaDraft.referenceUrl) ? (
                  <a
                    href={metaDraft.referenceUrl.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-app-accent hover:underline"
                  >
                    <span>Buka tautan referensi</span>
                    <ExternalLinkIcon className="h-3 w-3" />
                  </a>
                ) : null}
              </div>

              {/* Compact Content Context */}
              <div className="space-y-2 border-t border-border pt-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Format</span>
                  <span className="font-medium text-ink">
                    {CONTENT_FORMAT_LABELS[savedContent.format] ??
                      savedContent.format}
                  </span>
                </div>

                {savedContent.platforms && savedContent.platforms.length > 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-muted">Platform</span>
                    <div className="flex flex-wrap justify-end gap-1">
                      {savedContent.platforms.map((platform) => (
                        <PlatformTag key={platform} platform={platform} compact />
                      ))}
                    </div>
                  </div>
                ) : null}

                {savedContent.idea_id ? (
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="inline-flex items-center gap-1 text-muted">
                      <LightbulbIcon className="h-3.5 w-3.5" />
                      <span>Sumber</span>
                    </span>
                    <Link
                      href={`/app/${workspace.id}/ideas`}
                      className="font-medium text-app-accent hover:underline"
                    >
                      Terhubung Kotak Ide
                    </Link>
                  </div>
                ) : null}
              </div>
            </div>
          </aside>
        </div>
      ) : (
        <StoryboardWorkspace
          workspaceId={workspace.id}
          canEdit={canEdit}
          scenes={scriptDraft.scenes}
          assets={initialAssets}
          fieldErrors={fieldErrors}
          totalSeconds={storyboardSeconds}
          onAddScene={addScene}
          onUpdateScene={updateScene}
          onDuplicateScene={duplicateScene}
          onRemoveScene={removeScene}
          onMoveScene={moveScene}
          onOpenTemplatePicker={() => setTemplatePickerOpen(true)}
        />
      )}

      {/* Template Picker Modal */}
      <ModalDialog
        open={templatePickerOpen}
        onClose={() => {
          setTemplatePickerOpen(false);
          setPendingTemplate(null);
        }}
        title="Pilih Template Struktur Naskah"
        description="Template mengisi kerangka Hook, Narasi, CTA, dan scene storyboard yang bisa diubah sepenuhnya."
        maxWidthClass="max-w-xl"
      >
        {pendingTemplate ? (
          <div className="space-y-4">
            <AlertBanner
              tone="warning"
              message={`Naskah saat ini sudah memiliki isi atau scene. Menerapkan template "${pendingTemplate.name}" akan menggantikan isi draf di layar (sebelum disimpan, Anda masih dapat memuat ulang versi server).`}
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setPendingTemplate(null)}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => applyTemplateNow(pendingTemplate)}
              >
                Terapkan template
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {SCRIPT_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => requestApplyTemplate(tpl)}
                className="rounded-[9px] border border-border bg-surface p-3.5 text-left transition-colors hover:border-app-accent/55 hover:bg-app-accent/[0.03] cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-ink">
                    {tpl.name}
                  </span>
                  <span className="text-[11px] text-muted tabular-nums">
                    {tpl.scenes.length} scene
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  {tpl.summary}
                </p>
              </button>
            ))}
          </div>
        )}
      </ModalDialog>

      {/* Unsaved Changes Leave Confirmation */}
      <ModalDialog
        open={leaveConfirmOpen}
        onClose={() => setLeaveConfirmOpen(false)}
        title="Ada perubahan yang belum disimpan"
        description="Simpan perubahan naskah terlebih dahulu sebelum kembali ke daftar Studio Naskah?"
        maxWidthClass="max-w-md"
      >
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setLeaveConfirmOpen(false)}
          >
            Tetap di editor
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setLeaveConfirmOpen(false);
              router.push(`/app/${workspace.id}/scripts`);
            }}
          >
            Keluar tanpa simpan
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={saving}
            onClick={async () => {
              const saved = await performSave("manual");
              if (saved.ok) {
                setLeaveConfirmOpen(false);
                router.push(`/app/${workspace.id}/scripts`);
              }
            }}
          >
            Simpan &amp; keluar
          </Button>
        </div>
      </ModalDialog>
    </div>
  );
}
