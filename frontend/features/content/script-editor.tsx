"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ExternalLinkIcon } from "@/components/ui/icons";
import { StatusBadge } from "@/components/ui/status-badge";
import { TextareaField } from "@/components/ui/textarea";
import { getContentScript, saveContentScript } from "@/lib/api/client";
import {
  ApiClientError,
  type ScriptDetail,
  type ScriptSceneInput,
} from "@/lib/api/types";
import { formatDateTimeInTimezone } from "@/lib/production-meta";

interface SceneDraft {
  clientKey: string;
  title: string;
  narration: string;
  visual: string;
  sfxNotes: string;
  durationText: string;
  assetId: string | null;
}

interface ScriptDraft {
  hook: string;
  body: string;
  cta: string;
  scenes: SceneDraft[];
}

interface ScriptEditorProps {
  workspaceId: string;
  contentId: string;
  timezone: string;
  canEdit: boolean;
  initialScript: ScriptDetail;
  onDirtyChange?: (dirty: boolean) => void;
  onSaved?: (script: ScriptDetail) => void;
}

function toDraft(script: ScriptDetail): ScriptDraft {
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

function serializeDraft(draft: ScriptDraft): string {
  return JSON.stringify({
    hook: draft.hook,
    body: draft.body,
    cta: draft.cta,
    scenes: draft.scenes.map((scene) => ({
      title: scene.title,
      narration: scene.narration,
      visual: scene.visual,
      sfxNotes: scene.sfxNotes,
      durationText: scene.durationText.trim(),
      assetId: scene.assetId,
    })),
  });
}

function formatTotalDuration(seconds: number): string {
  if (seconds <= 0) {
    return "0 detik";
  }
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  if (mins === 0) {
    return `${rem} detik`;
  }
  return rem === 0 ? `${mins} menit` : `${mins} mnt ${rem} dtk`;
}

export function ScriptEditor({
  workspaceId,
  contentId,
  timezone,
  canEdit,
  initialScript,
  onDirtyChange,
  onSaved,
}: ScriptEditorProps) {
  const [savedScript, setSavedScript] = useState<ScriptDetail>(initialScript);
  const [draft, setDraft] = useState<ScriptDraft>(() => toDraft(initialScript));
  const [nextSceneCounter, setNextSceneCounter] = useState(
    (initialScript.scenes?.length ?? 0) + 1,
  );

  const [saving, setSaving] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saveFeedback, setSaveFeedback] = useState<{
    tone: "success" | "danger" | "warning";
    message: string;
    isConflict?: boolean;
  } | null>(null);

  const savedSignature = useMemo(
    () => serializeDraft(toDraft(savedScript)),
    [savedScript],
  );
  const currentSignature = useMemo(() => serializeDraft(draft), [draft]);
  const isDirty = savedSignature !== currentSignature;

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    if (!isDirty) {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  const totalSeconds = useMemo(() => {
    return draft.scenes.reduce((sum, scene) => {
      const parsed = Number.parseInt(scene.durationText.trim(), 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        return sum + parsed;
      }
      return sum;
    }, 0);
  }, [draft.scenes]);

  const addScene = () => {
    if (!canEdit || draft.scenes.length >= 100) {
      return;
    }
    const key = `new-scene-${nextSceneCounter}`;
    setNextSceneCounter((prev) => prev + 1);
    setDraft((prev) => ({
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
    patch: Partial<Omit<SceneDraft, "clientKey">>,
  ) => {
    setDraft((prev) => ({
      ...prev,
      scenes: prev.scenes.map((scene) =>
        scene.clientKey === clientKey ? { ...scene, ...patch } : scene,
      ),
    }));
  };

  const removeScene = (clientKey: string) => {
    setDraft((prev) => ({
      ...prev,
      scenes: prev.scenes.filter((scene) => scene.clientKey !== clientKey),
    }));
  };

  const moveScene = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draft.scenes.length) {
      return;
    }
    setDraft((prev) => {
      const copy = [...prev.scenes];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return { ...prev, scenes: copy };
    });
  };

  const handleSave = async () => {
    if (!canEdit) {
      return;
    }

    setSaveFeedback(null);
    const errors: Record<string, string> = {};

    if (draft.hook.length > 2000) {
      errors.hook = "Hook maksimal 2.000 karakter.";
    }
    if (draft.body.length > 50000) {
      errors.body = "Isi naskah maksimal 50.000 karakter.";
    }
    if (draft.cta.length > 1000) {
      errors.cta = "CTA maksimal 1.000 karakter.";
    }

    const scenesPayload: ScriptSceneInput[] = [];
    for (let index = 0; index < draft.scenes.length; index += 1) {
      const scene = draft.scenes[index];
      const trimmedDuration = scene.durationText.trim();
      let durationSeconds: number | null = null;

      if (trimmedDuration !== "") {
        if (!/^\d+$/.test(trimmedDuration)) {
          errors[`scenes.${index}.duration_seconds`] =
            "Durasi harus berupa angka bulat detik (0 atau lebih).";
        } else {
          const parsed = Number.parseInt(trimmedDuration, 10);
          if (parsed < 0 || parsed > 36000) {
            errors[`scenes.${index}.duration_seconds`] =
              "Durasi harus antara 0 hingga 36.000 detik.";
          } else {
            durationSeconds = parsed;
          }
        }
      }

      if (scene.narration.length > 5000) {
        errors[`scenes.${index}.narration`] = "Narasi maksimal 5.000 karakter.";
      }
      if (scene.visual.length > 5000) {
        errors[`scenes.${index}.visual`] = "Arahan visual maksimal 5.000 karakter.";
      }

      scenesPayload.push({
        title: scene.title,
        narration: scene.narration,
        visual: scene.visual,
        sfx_notes: scene.sfxNotes,
        duration_seconds: durationSeconds,
        asset_id: scene.assetId,
      });
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setSaveFeedback({
        tone: "danger",
        message: "Periksa kembali isian naskah yang ditandai sebelum menyimpan.",
      });
      return;
    }

    setFieldErrors({});
    setSaving(true);

    try {
      const updated = await saveContentScript(workspaceId, contentId, {
        hook: draft.hook,
        body: draft.body,
        cta: draft.cta,
        version: savedScript.version,
        scenes: scenesPayload,
      });
      setSavedScript(updated);
      setDraft(toDraft(updated));
      setSaveFeedback({
        tone: "success",
        message: `Naskah tersimpan (versi ${updated.version}).`,
      });
      onSaved?.(updated);
    } catch (err) {
      // Preserve local draft intact so creator work is never lost on failed save.
      if (err instanceof ApiClientError) {
        if (err.fields) {
          const mapped: Record<string, string> = {};
          for (const [key, messages] of Object.entries(err.fields)) {
            if (messages.length > 0) {
              mapped[key] = messages[0];
            }
          }
          setFieldErrors(mapped);
        }
        setSaveFeedback({
          tone: err.code === "VERSION_CONFLICT" ? "warning" : "danger",
          message: `${err.message} Draf lokal Anda tetap dipertahankan di layar.`,
          isConflict: err.code === "VERSION_CONFLICT",
        });
      } else {
        setSaveFeedback({
          tone: "danger",
          message:
            "Gagal menyimpan naskah karena gangguan koneksi. Draf lokal Anda tetap aman—silakan coba simpan lagi.",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleReloadFromServer = async () => {
    setReloading(true);
    try {
      const latest = await getContentScript(workspaceId, contentId);
      setSavedScript(latest);
      setDraft(toDraft(latest));
      setFieldErrors({});
      setSaveFeedback({
        tone: "success",
        message: `Versi terbaru dari server (v${latest.version}) berhasil dimuat.`,
      });
    } catch (err) {
      setSaveFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal memuat naskah terbaru dari server.",
      });
    } finally {
      setReloading(false);
    }
  };

  return (
    <div className="max-w-[720px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border bg-surface px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          {isDirty ? (
            <StatusBadge tone="warning" label="Ada perubahan belum disimpan" />
          ) : savedScript.version > 0 ? (
            <StatusBadge
              tone="success"
              label={`Tersimpan · v${savedScript.version}`}
            />
          ) : (
            <StatusBadge tone="neutral" label="Belum pernah disimpan" />
          )}

          {savedScript.updated_at ? (
            <span className="text-xs text-muted tabular-nums">
              Terakhir disimpan {formatDateTimeInTimezone(savedScript.updated_at, timezone)}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/app/${workspaceId}/scripts/${contentId}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-canvas hover:text-app-accent"
          >
            <ExternalLinkIcon className="h-3.5 w-3.5" />
            <span>Buka di Studio Naskah</span>
          </Link>
          {canEdit ? (
            <Button
              variant="primary"
              size="sm"
              disabled={saving || !isDirty}
              onClick={() => void handleSave()}
            >
              {saving ? "Menyimpan..." : "Simpan naskah"}
            </Button>
          ) : null}
        </div>
      </div>

      {saveFeedback ? (
        <div className="space-y-2">
          <AlertBanner tone={saveFeedback.tone} message={saveFeedback.message} />
          {saveFeedback.tone !== "success" && canEdit ? (
            <div className="flex flex-wrap gap-2">
              {!saveFeedback.isConflict ? (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={saving}
                  onClick={() => void handleSave()}
                >
                  Coba simpan lagi
                </Button>
              ) : null}
              {saveFeedback.isConflict ? (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={reloading}
                  onClick={() => void handleReloadFromServer()}
                >
                  {reloading ? "Memuat..." : "Muat versi terbaru dari server"}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <Card>
        <CardContent className="space-y-5 py-5">
          <TextareaField
            label="Hook (3 detik pertama)"
            rows={3}
            maxLength={2000}
            disabled={!canEdit}
            value={draft.hook}
            onChange={(e) => setDraft((prev) => ({ ...prev, hook: e.target.value }))}
            placeholder="Kalimat pembuka atau pertanyaan yang langsung menahan perhatian penonton."
            hint={`${draft.hook.length}/2.000 karakter`}
            error={fieldErrors.hook}
          />

          <TextareaField
            label="Isi Naskah (teks polos / Markdown)"
            rows={10}
            maxLength={50000}
            disabled={!canEdit}
            value={draft.body}
            onChange={(e) => setDraft((prev) => ({ ...prev, body: e.target.value }))}
            placeholder="Tulis alur cerita, narasi utama, atau poin edukasi di sini. Teks disimpan aman sebagai plain text."
            hint={`${draft.body.length.toLocaleString("id-ID")}/50.000 karakter`}
            error={fieldErrors.body}
          />

          <TextareaField
            label="Call to Action (CTA)"
            rows={2}
            maxLength={1000}
            disabled={!canEdit}
            value={draft.cta}
            onChange={(e) => setDraft((prev) => ({ ...prev, cta: e.target.value }))}
            placeholder="Ajakan penutup, misal: simpan video ini atau tulis topik berikutnya di komentar."
            hint={`${draft.cta.length}/1.000 karakter`}
            error={fieldErrors.cta}
          />
        </CardContent>
      </Card>

      <section aria-label="Rincian scene" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold tracking-tight text-ink">
              Rincian Scene (opsional)
            </h3>
            <p className="text-xs text-muted tabular-nums">
              {draft.scenes.length} scene · Estimasi total durasi {formatTotalDuration(totalSeconds)}
            </p>
          </div>

          {canEdit ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={addScene}
              disabled={draft.scenes.length >= 100}
            >
              + Tambah scene
            </Button>
          ) : null}
        </div>

        {draft.scenes.length === 0 ? (
          <div className="rounded-[10px] border border-dashed border-border bg-canvas px-4 py-5 text-sm text-muted">
            Belum ada rincian scene. Tambahkan scene jika Anda ingin membagi narasi, arahan visual animasi, dan durasi per adegan.
          </div>
        ) : (
          <ol className="space-y-3">
            {draft.scenes.map((scene, index) => (
              <li key={scene.clientKey}>
                <Card>
                  <CardContent className="space-y-3 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
                      <span className="text-xs font-semibold uppercase tracking-wider text-muted tabular-nums">
                        Scene {index + 1}
                      </span>

                      {canEdit ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={index === 0}
                            onClick={() => moveScene(index, -1)}
                            aria-label={`Naikkan Scene ${index + 1}`}
                          >
                            Naik
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={index === draft.scenes.length - 1}
                            onClick={() => moveScene(index, 1)}
                            aria-label={`Turunkan Scene ${index + 1}`}
                          >
                            Turun
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => removeScene(scene.clientKey)}
                            aria-label={`Hapus Scene ${index + 1}`}
                          >
                            Hapus
                          </Button>
                        </div>
                      ) : null}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <TextareaField
                        label="Narasi / Voiceover"
                        rows={3}
                        maxLength={5000}
                        disabled={!canEdit}
                        value={scene.narration}
                        onChange={(e) =>
                          updateScene(scene.clientKey, { narration: e.target.value })
                        }
                        placeholder="Kalimat yang diucapkan pada scene ini..."
                        error={fieldErrors[`scenes.${index}.narration`]}
                      />

                      <TextareaField
                        label="Visual / Arahan Animasi"
                        rows={3}
                        maxLength={5000}
                        disabled={!canEdit}
                        value={scene.visual}
                        onChange={(e) =>
                          updateScene(scene.clientKey, { visual: e.target.value })
                        }
                        placeholder="Gerakan karakter stickman, teks di layar, atau efek suara..."
                        error={fieldErrors[`scenes.${index}.visual`]}
                      />
                    </div>

                    <div className="max-w-[220px]">
                      <label
                        htmlFor={`scene-duration-${scene.clientKey}`}
                        className="block text-xs font-medium text-ink"
                      >
                        Estimasi durasi (detik)
                      </label>
                      <input
                        id={`scene-duration-${scene.clientKey}`}
                        type="number"
                        min={0}
                        max={36000}
                        step={1}
                        disabled={!canEdit}
                        value={scene.durationText}
                        onChange={(e) =>
                          updateScene(scene.clientKey, {
                            durationText: e.target.value,
                          })
                        }
                        placeholder="Contoh: 6"
                        className="mt-1 block w-full min-h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-ink tabular-nums disabled:bg-canvas disabled:text-muted"
                      />
                      {fieldErrors[`scenes.${index}.duration_seconds`] ? (
                        <p role="alert" className="mt-1 text-xs font-medium text-danger">
                          {fieldErrors[`scenes.${index}.duration_seconds`]}
                        </p>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ol>
        )}
      </section>

      {canEdit ? (
        <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
          <Button
            variant="primary"
            size="md"
            disabled={saving || !isDirty}
            onClick={() => void handleSave()}
          >
            {saving ? "Menyimpan..." : "Simpan naskah"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
