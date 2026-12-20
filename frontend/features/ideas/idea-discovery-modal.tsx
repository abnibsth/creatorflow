"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import {
  BookmarkCheckIcon,
  BookmarkPlusIcon,
  ClockIcon,
  CompassIcon,
  RefreshCwIcon,
} from "@/components/ui/icons";
import { InputField } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";
import { createIdea, getIdeaRecommendations } from "@/lib/api/client";
import {
  ApiClientError,
  type ContentFormat,
  type IdeaCategory,
  type IdeaDurationBucket,
  type IdeaItem,
  type IdeaPlatform,
  type IdeaRecommendationItem,
} from "@/lib/api/types";
import {
  CONTENT_FORMAT_LABELS,
  CONTENT_FORMAT_OPTIONS,
  IDEA_CATEGORY_OPTIONS,
  IDEA_DURATION_BUCKET_OPTIONS,
  IDEA_PLATFORM_LABELS,
  IDEA_PLATFORM_OPTIONS,
} from "@/lib/production-meta";

interface IdeaDiscoveryModalProps {
  open: boolean;
  workspaceId: string;
  canEdit: boolean;
  savedSourceKeys: ReadonlySet<string>;
  onClose: () => void;
  onIdeaSaved: (idea: IdeaItem) => void;
}

const NICHE_SELECT_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "all", label: "Semua niche / kategori" },
  ...IDEA_CATEGORY_OPTIONS.filter((opt) => opt.value !== "umum"),
];

const PLATFORM_SELECT_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "all", label: "Semua platform" },
  ...IDEA_PLATFORM_OPTIONS.map((opt) => ({
    value: opt.value,
    label: opt.label,
  })),
];

const STYLE_SELECT_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "all", label: "Semua gaya konten" },
  ...CONTENT_FORMAT_OPTIONS,
];

const DURATION_SELECT_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "all", label: "Semua estimasi durasi" },
  ...IDEA_DURATION_BUCKET_OPTIONS,
];

function IdeaDiscoveryModalBody({
  workspaceId,
  canEdit,
  savedSourceKeys,
  onIdeaSaved,
}: Omit<IdeaDiscoveryModalProps, "open" | "onClose">) {
  const [niche, setNiche] = useState<string>("all");
  const [platform, setPlatform] = useState<string>("all");
  const [style, setStyle] = useState<string>("all");
  const [duration, setDuration] = useState<string>("all");
  const [topic, setTopic] = useState("");
  const [audience, setAudience] = useState("");

  const [results, setResults] = useState<IdeaRecommendationItem[]>([]);
  const [sourceLabel, setSourceLabel] = useState(
    "Rekomendasi terkurasi evergreen",
  );
  const [totalAvailable, setTotalAvailable] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [savedKeysLocal, setSavedKeysLocal] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "warning" | "danger";
    message: string;
  } | null>(null);

  const runSearch = useCallback(
    async (
      params: {
        niche: string;
        platform: string;
        style: string;
        duration: string;
        topic: string;
        audience: string;
        exclude?: string[];
      },
      signal?: AbortSignal,
    ) => {
      setLoading(true);
      setError(null);
      try {
        const res = await getIdeaRecommendations(
          workspaceId,
          {
            category:
              params.niche === "all" ? undefined : (params.niche as IdeaCategory),
            platform:
              params.platform === "all"
                ? undefined
                : (params.platform as IdeaPlatform),
            style:
              params.style === "all"
                ? undefined
                : (params.style as ContentFormat),
            duration:
              params.duration === "all"
                ? undefined
                : (params.duration as IdeaDurationBucket),
            topic: params.topic.trim() || undefined,
            audience: params.audience.trim() || undefined,
            exclude: params.exclude,
            limit: 6,
          },
          signal,
        );
        setResults(res.items);
        setTotalAvailable(res.total_available);
        if (res.source_label) {
          setSourceLabel(res.source_label);
        }
      } catch (err) {
        if (signal?.aborted) {
          return;
        }
        if (err instanceof ApiClientError) {
          setError(
            err.status === 404
              ? "Endpoint rekomendasi belum aktif di server backend. Jalankan migrasi dan mulai ulang Laravel Go."
              : err.message,
          );
        } else {
          setError("Gagal memuat rekomendasi ide. Silakan coba lagi.");
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [workspaceId],
  );

  useEffect(() => {
    const controller = new AbortController();
    void getIdeaRecommendations(workspaceId, { limit: 6 }, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) {
          return;
        }
        setResults(res.items);
        setTotalAvailable(res.total_available);
        if (res.source_label) {
          setSourceLabel(res.source_label);
        }
        setError(null);
      })
      .catch((err) => {
        if (controller.signal.aborted) {
          return;
        }
        if (err instanceof ApiClientError) {
          setError(
            err.status === 404
              ? "Endpoint rekomendasi belum aktif di server backend. Jalankan migrasi dan mulai ulang Laravel Go."
              : err.message,
          );
        } else {
          setError("Gagal memuat rekomendasi ide. Silakan coba lagi.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [workspaceId]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);
    void runSearch({ niche, platform, style, duration, topic, audience });
  };

  const handleReset = () => {
    setNiche("all");
    setPlatform("all");
    setStyle("all");
    setDuration("all");
    setTopic("");
    setAudience("");
    setFeedback(null);
    void runSearch({
      niche: "all",
      platform: "all",
      style: "all",
      duration: "all",
      topic: "",
      audience: "",
    });
  };

  const handleShuffle = () => {
    setFeedback(null);
    void runSearch({
      niche,
      platform,
      style,
      duration,
      topic,
      audience,
      exclude: results.map((item) => item.key),
    });
  };

  const handleSave = async (rec: IdeaRecommendationItem) => {
    if (!canEdit) {
      return;
    }
    setSavingKey(rec.key);
    setFeedback(null);
    try {
      const created = await createIdea(workspaceId, {
        title: rec.title,
        hook: rec.hook,
        description: rec.description,
        category: rec.category,
        format: rec.format,
        platform: rec.platform,
        priority: "medium",
        estimated_duration: rec.estimated_duration,
        source_key: rec.key,
        tags: rec.tags,
      });
      setSavedKeysLocal((prev) =>
        prev.includes(rec.key) ? prev : [...prev, rec.key],
      );
      setFeedback({
        tone: "success",
        message: `Ide "${rec.title}" tersimpan ke Kotak Ide.`,
      });
      onIdeaSaved(created);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "DUPLICATE_IDEA") {
        setSavedKeysLocal((prev) =>
          prev.includes(rec.key) ? prev : [...prev, rec.key],
        );
        setFeedback({
          tone: "warning",
          message: "Ide ini sudah tersimpan di Kotak Ide Anda.",
        });
      } else {
        setFeedback({
          tone: "danger",
          message:
            err instanceof ApiClientError
              ? err.message
              : "Gagal menyimpan ide ke workspace.",
        });
      }
    } finally {
      setSavingKey(null);
    }
  };

  const isSaved = (key: string) =>
    savedSourceKeys.has(key.toLowerCase()) || savedKeysLocal.includes(key);

  return (
    <div className="space-y-5">
      {/* Honest source disclosure */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] border border-border bg-canvas px-3.5 py-2.5 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5 font-medium text-ink">
          <CompassIcon className="h-4 w-4 text-app-accent" />
          <span>{sourceLabel}</span>
        </span>
        <span>Ide yang sudah ada di Kotak Ide otomatis disaring.</span>
      </div>

      {/* Discovery criteria form */}
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField
            label="Niche / Kategori"
            value={niche}
            onChange={(e) => setNiche(e.target.value)}
            options={NICHE_SELECT_OPTIONS}
          />
          <SelectField
            label="Platform target"
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            options={PLATFORM_SELECT_OPTIONS}
          />
          <SelectField
            label="Gaya konten"
            value={style}
            onChange={(e) => setStyle(e.target.value)}
            options={STYLE_SELECT_OPTIONS}
          />
          <SelectField
            label="Estimasi durasi"
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            options={DURATION_SELECT_OPTIONS}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <InputField
            label="Topik atau kata kunci (opsional)"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            maxLength={120}
            placeholder="Mis. hook, audio, stickman, batching"
          />
          <InputField
            label="Target audiens (opsional)"
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
            maxLength={100}
            placeholder="Mis. kreator pemula, mahasiswa, UMKM"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="primary" size="sm" disabled={loading}>
              {loading ? "Mencari..." : "Cari rekomendasi"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={loading || results.length === 0}
              onClick={handleShuffle}
            >
              <RefreshCwIcon className="h-4 w-4 text-muted" />
              <span>Variasi lain</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={loading}
              onClick={handleReset}
            >
              Reset
            </Button>
          </div>
          {!loading && !error ? (
            <span className="text-xs text-muted tabular-nums">
              {totalAvailable} ide tersedia
            </span>
          ) : null}
        </div>
      </form>

      {feedback ? (
        <AlertBanner tone={feedback.tone} message={feedback.message} />
      ) : null}

      {/* Results list */}
      <div className="space-y-2.5 border-t border-border pt-4">
        {error ? (
          <div className="flex flex-col gap-2 rounded-[9px] border border-danger/25 bg-danger/5 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-danger">{error}</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                void runSearch({ niche, platform, style, duration, topic, audience })
              }
            >
              Coba lagi
            </Button>
          </div>
        ) : loading ? (
          <div className="space-y-2.5" aria-busy="true">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-24 animate-pulse rounded-[10px] border border-border bg-canvas"
              />
            ))}
          </div>
        ) : results.length === 0 ? (
          <div className="rounded-[10px] border border-border bg-canvas/60 p-4 text-center">
            <p className="text-sm font-medium text-ink">
              Belum ada ide terkurasi yang cocok dengan filter ini
            </p>
            <p className="mt-1 text-[13px] text-muted">
              Coba perluas pilihan niche, platform, atau durasi untuk melihat lebih banyak saran.
            </p>
            <div className="mt-3">
              <Button variant="secondary" size="sm" onClick={handleReset}>
                Reset semua filter
              </Button>
            </div>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {results.map((rec) => {
              const saved = isSaved(rec.key);
              const isSaving = savingKey === rec.key;

              return (
                <li
                  key={rec.key}
                  className="rounded-[10px] border border-border bg-surface p-3.5 transition-colors hover:border-ink/20"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="rounded-[6px] bg-app-accent/10 px-2 py-0.5 font-medium text-app-accent">
                          {rec.category_label}
                        </span>
                        <span className="rounded-[6px] border border-border bg-canvas px-2 py-0.5 font-medium text-ink/85">
                          {IDEA_PLATFORM_LABELS[rec.platform] ?? rec.platform}
                        </span>
                        <span className="inline-flex items-center gap-1 text-muted">
                          <ClockIcon className="h-3.5 w-3.5" />
                          <span>{rec.estimated_duration}</span>
                        </span>
                        <span className="text-muted">
                          · {CONTENT_FORMAT_LABELS[rec.format] ?? rec.format}
                        </span>
                      </div>

                      <h3 className="text-[15px] font-semibold leading-snug text-ink">
                        {rec.title}
                      </h3>

                      <p className="border-l-2 border-app-accent/35 pl-2.5 text-[13px] text-ink/85">
                        &ldquo;{rec.hook}&rdquo;
                      </p>

                      <p className="text-[13px] leading-relaxed text-muted">
                        {rec.description}
                      </p>

                      {rec.audience ? (
                        <p className="text-xs text-muted">
                          Target audiens: {rec.audience}
                        </p>
                      ) : null}
                    </div>

                    {canEdit ? (
                      <div className="shrink-0 sm:pt-0.5">
                        <button
                          type="button"
                          disabled={saved || isSaving}
                          onClick={() => void handleSave(rec)}
                          className={`inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[8px] px-3 text-[13px] font-medium transition-colors cursor-pointer sm:w-auto disabled:cursor-default ${
                            saved
                              ? "border border-success/30 bg-success/10 text-success"
                              : "bg-app-accent text-white hover:bg-sky-deep disabled:opacity-60"
                          }`}
                        >
                          {saved ? (
                            <>
                              <BookmarkCheckIcon className="h-4 w-4" />
                              <span>Tersimpan</span>
                            </>
                          ) : (
                            <>
                              <BookmarkPlusIcon className="h-4 w-4" />
                              <span>
                                {isSaving ? "Menyimpan..." : "Simpan ide"}
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

export function IdeaDiscoveryModal({
  open,
  onClose,
  ...rest
}: IdeaDiscoveryModalProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Temukan Ide Konten"
      description="Saring rekomendasi terkurasi berdasarkan niche, platform, gaya, dan durasi lalu simpan langsung ke Kotak Ide."
      maxWidthClass="max-w-2xl"
    >
      {open ? <IdeaDiscoveryModalBody {...rest} /> : null}
    </ModalDialog>
  );
}
