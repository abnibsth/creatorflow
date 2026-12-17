"use client";

import { useState } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import {
  BookmarkCheckIcon,
  BookmarkPlusIcon,
  ChevronDownIcon,
  ClockIcon,
  CompassIcon,
  EyeIcon,
  RefreshCwIcon,
  XIcon,
} from "@/components/ui/icons";
import { createIdea, getIdeaRecommendations } from "@/lib/api/client";
import {
  ApiClientError,
  type IdeaCategory,
  type IdeaItem,
  type IdeaRecommendationItem,
  type IdeaRecommendationsData,
  type RecommendationCategoryOption,
} from "@/lib/api/types";
import {
  CONTENT_FORMAT_LABELS,
  IDEA_CATEGORY_LABELS,
  IDEA_PLATFORM_LABELS,
} from "@/lib/production-meta";
import type { DiscoveryPanelState } from "./idea-preferences";

const FALLBACK_CATEGORIES: RecommendationCategoryOption[] = [
  { value: "edukasi", label: "Edukasi" },
  { value: "produktivitas", label: "Produktivitas" },
  { value: "storytelling", label: "Storytelling" },
  { value: "animasi", label: "Animasi" },
  { value: "teknologi", label: "Teknologi" },
  { value: "bisnis", label: "Bisnis" },
  { value: "kreativitas", label: "Kreativitas" },
  { value: "gaya_hidup", label: "Gaya Hidup" },
];

interface IdeaDiscoveryPanelProps {
  workspaceId: string;
  canEdit: boolean;
  panelState: DiscoveryPanelState;
  initialData: IdeaRecommendationsData | null;
  initialError: string | null;
  savedSourceKeys: ReadonlySet<string>;
  onChangePanelState: (next: DiscoveryPanelState) => void;
  onOpenDiscoveryModal: () => void;
  onIdeaSaved: (idea: IdeaItem) => void;
}

export function IdeaDiscoveryPanel({
  workspaceId,
  canEdit,
  panelState,
  initialData,
  initialError,
  savedSourceKeys,
  onChangePanelState,
  onOpenDiscoveryModal,
  onIdeaSaved,
}: IdeaDiscoveryPanelProps) {
  const [data, setData] = useState<IdeaRecommendationsData | null>(initialData);
  const [selectedCategory, setSelectedCategory] = useState<IdeaCategory | "all">(
    "all",
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [recentlySavedKeys, setRecentlySavedKeys] = useState<string[]>([]);
  const [actionFeedback, setActionFeedback] = useState<{
    tone: "success" | "warning" | "danger";
    message: string;
  } | null>(null);
  const [previewItem, setPreviewItem] = useState<IdeaRecommendationItem | null>(
    null,
  );

  if (panelState === "dismissed") {
    return null;
  }

  const isCollapsed = panelState === "collapsed";
  const categories =
    data?.categories && data.categories.length > 0
      ? data.categories
      : FALLBACK_CATEGORIES;
  const visibleItems = (data?.items ?? []).slice(0, 3);

  const loadRecommendations = async (options: {
    category: IdeaCategory | "all";
    exclude?: string[];
  }) => {
    setLoading(true);
    setError(null);
    setActionFeedback(null);
    try {
      const next = await getIdeaRecommendations(workspaceId, {
        category: options.category === "all" ? undefined : options.category,
        exclude: options.exclude,
        limit: 3,
      });
      setData(next);
      setSelectedCategory(options.category);
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 404) {
          setError(
            "Endpoint rekomendasi belum aktif di server backend. Jalankan migrasi dan mulai ulang server Laravel Go.",
          );
        } else {
          setError(err.message);
        }
      } else {
        setError("Gagal memuat rekomendasi ide. Silakan coba lagi.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCategorySelect = (category: IdeaCategory | "all") => {
    if (category === selectedCategory && !error) {
      return;
    }
    void loadRecommendations({ category });
  };

  const handleRefresh = () => {
    const currentKeys = visibleItems.map((item) => item.key);
    void loadRecommendations({
      category: selectedCategory,
      exclude: currentKeys,
    });
  };

  const handleSaveRecommendation = async (rec: IdeaRecommendationItem) => {
    if (!canEdit) {
      return;
    }
    setSavingKey(rec.key);
    setActionFeedback(null);
    try {
      const saved = await createIdea(workspaceId, {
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
      setRecentlySavedKeys((prev) =>
        prev.includes(rec.key) ? prev : [...prev, rec.key],
      );
      setActionFeedback({
        tone: "success",
        message: `Ide "${rec.title}" disimpan ke Kotak Ide.`,
      });
      onIdeaSaved(saved);
      if (previewItem?.key === rec.key) {
        setPreviewItem(null);
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "DUPLICATE_IDEA") {
        setRecentlySavedKeys((prev) =>
          prev.includes(rec.key) ? prev : [...prev, rec.key],
        );
        setActionFeedback({
          tone: "warning",
          message: "Ide ini sudah tersimpan di Kotak Ide Anda.",
        });
      } else {
        setActionFeedback({
          tone: "danger",
          message:
            err instanceof ApiClientError
              ? err.message
              : "Gagal menyimpan ide ke Kotak Ide.",
        });
      }
    } finally {
      setSavingKey(null);
    }
  };

  const isKeySaved = (key: string) =>
    savedSourceKeys.has(key.toLowerCase()) || recentlySavedKeys.includes(key);

  return (
    <>
      <section
        aria-label="Eksplorasi ide konten"
        className="overflow-hidden rounded-[12px] border border-border bg-surface"
      >
        {/* Branded discovery header */}
        <div className="flex flex-col justify-between gap-4 bg-app-accent px-5 py-4 text-white sm:flex-row sm:items-center">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-lime px-2.5 py-0.5 text-xs font-semibold text-ink">
                <CompassIcon className="h-3.5 w-3.5" />
                <span>Terkurasi · Evergreen</span>
              </span>
              <span className="text-xs text-white/80">
                Disaring dari bank ide aktif workspace
              </span>
            </div>
            <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-white sm:text-[18px]">
              Bingung mau bikin konten apa?
            </h2>
            <p className="text-sm text-white/85">
              Temukan ide berdasarkan niche, platform, dan gaya kontenmu.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenDiscoveryModal}
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-lime px-3.5 text-sm font-medium text-ink transition-all hover:brightness-95 cursor-pointer"
            >
              <CompassIcon className="h-[18px] w-[18px]" />
              <span>Temukan ide</span>
            </button>

            <button
              type="button"
              aria-expanded={!isCollapsed}
              onClick={() =>
                onChangePanelState(isCollapsed ? "open" : "collapsed")
              }
              className="inline-flex h-9 items-center gap-1 rounded-[8px] bg-white/15 px-3 text-[13px] font-medium text-white transition-colors hover:bg-white/25 cursor-pointer"
            >
              <span>{isCollapsed ? "Tampilkan saran" : "Ciutkan"}</span>
              <ChevronDownIcon
                className={`h-4 w-4 transition-transform ${
                  isCollapsed ? "" : "rotate-180"
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => onChangePanelState("dismissed")}
              aria-label="Sembunyikan panel eksplorasi ide"
              title="Sembunyikan panel"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-white/80 transition-colors hover:bg-white/15 hover:text-white cursor-pointer"
            >
              <XIcon className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>

        {/* Collapsible recommendations shelf */}
        {!isCollapsed ? (
          <div className="space-y-4 px-5 py-4">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div
                role="group"
                aria-label="Filter kategori rekomendasi"
                className="flex flex-wrap items-center gap-1.5"
              >
                <button
                  type="button"
                  onClick={() => handleCategorySelect("all")}
                  disabled={loading}
                  className={`h-8 rounded-full border px-3 text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                    selectedCategory === "all"
                      ? "border-app-accent bg-app-accent/10 text-app-accent"
                      : "border-border bg-surface text-muted hover:bg-canvas hover:text-ink"
                  }`}
                >
                  Semua
                </button>
                {categories.map((cat) => {
                  const active = selectedCategory === cat.value;
                  return (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => handleCategorySelect(cat.value)}
                      disabled={loading}
                      className={`h-8 rounded-full border px-3 text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                        active
                          ? "border-app-accent bg-app-accent/10 text-app-accent"
                          : "border-border bg-surface text-muted hover:bg-canvas hover:text-ink"
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleRefresh}
                disabled={loading}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 self-start rounded-[8px] border border-border bg-surface px-3 text-[13px] font-medium text-ink transition-colors hover:bg-canvas disabled:opacity-50 cursor-pointer sm:self-auto"
              >
                <RefreshCwIcon
                  className={`h-4 w-4 text-muted ${loading ? "animate-spin" : ""}`}
                />
                <span>Muat ulang</span>
              </button>
            </div>

            {actionFeedback ? (
              <AlertBanner
                tone={actionFeedback.tone}
                message={actionFeedback.message}
              />
            ) : null}

            {error ? (
              <div className="flex flex-col gap-3 rounded-[10px] border border-danger/25 bg-danger/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-danger">{error}</p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    void loadRecommendations({ category: selectedCategory })
                  }
                >
                  Coba lagi
                </Button>
              </div>
            ) : loading ? (
              <div
                aria-busy="true"
                aria-label="Memuat rekomendasi ide"
                className="grid gap-3.5 md:grid-cols-3"
              >
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="space-y-3 rounded-[10px] border border-border bg-canvas/50 p-4"
                  >
                    <div className="h-4 w-24 animate-pulse rounded bg-border/60" />
                    <div className="h-5 w-4/5 animate-pulse rounded bg-border/70" />
                    <div className="h-10 w-full animate-pulse rounded bg-border/50" />
                    <div className="h-8 w-full animate-pulse rounded bg-border/50" />
                  </div>
                ))}
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="flex flex-col gap-2 rounded-[10px] border border-border bg-canvas/60 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted">
                  Semua ide terkurasi di kategori ini sudah tersimpan di Kotak Ide.
                </p>
                <div className="flex items-center gap-2">
                  {selectedCategory !== "all" ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleCategorySelect("all")}
                    >
                      Lihat semua kategori
                    </Button>
                  ) : null}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={onOpenDiscoveryModal}
                  >
                    Cari dengan filter khusus
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid gap-3.5 md:grid-cols-3">
                {visibleItems.map((rec) => {
                  const saved = isKeySaved(rec.key);
                  const isSaving = savingKey === rec.key;

                  return (
                    <article
                      key={rec.key}
                      className="flex flex-col justify-between gap-3 rounded-[10px] border border-border bg-canvas/40 p-4 transition-colors hover:border-ink/20 hover:bg-surface"
                    >
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                          <span className="inline-flex items-center rounded-[6px] bg-app-accent/10 px-2 py-0.5 font-medium text-app-accent">
                            {rec.category_label ||
                              IDEA_CATEGORY_LABELS[rec.category] ||
                              rec.category}
                          </span>
                          <span className="inline-flex items-center gap-1 text-muted">
                            <ClockIcon className="h-3.5 w-3.5" />
                            <span>{rec.estimated_duration}</span>
                          </span>
                        </div>

                        <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink">
                          {rec.title}
                        </h3>

                        <p className="line-clamp-2 border-l-2 border-app-accent/40 pl-2.5 text-[13px] leading-relaxed text-muted">
                          &ldquo;{rec.hook}&rdquo;
                        </p>
                      </div>

                      <div className="space-y-3 pt-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                          <span className="rounded-[6px] border border-border bg-surface px-2 py-0.5 font-medium text-ink/85">
                            {IDEA_PLATFORM_LABELS[rec.platform] ?? rec.platform}
                          </span>
                          <span>
                            {CONTENT_FORMAT_LABELS[rec.format] ?? rec.format}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 border-t border-border/80 pt-3">
                          {canEdit ? (
                            <button
                              type="button"
                              disabled={saved || isSaving}
                              onClick={() => void handleSaveRecommendation(rec)}
                              className={`inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[8px] px-2.5 text-[13px] font-medium transition-colors cursor-pointer disabled:cursor-default ${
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
                          ) : null}

                          <button
                            type="button"
                            onClick={() => setPreviewItem(rec)}
                            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[8px] border border-border bg-surface px-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-canvas cursor-pointer"
                          >
                            <EyeIcon className="h-4 w-4 text-muted" />
                            <span>Detail</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}
      </section>

      {/* Recommendation preview modal */}
      <ModalDialog
        open={previewItem !== null}
        onClose={() => setPreviewItem(null)}
        title={previewItem?.title ?? "Detail rekomendasi ide"}
        description={
          previewItem
            ? `${previewItem.category_label} · ${IDEA_PLATFORM_LABELS[previewItem.platform] ?? previewItem.platform} · ${previewItem.estimated_duration}`
            : undefined
        }
        maxWidthClass="max-w-lg"
      >
        {previewItem ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center rounded-full bg-lime/70 px-2.5 py-0.5 font-medium text-ink">
                Terkurasi · Evergreen
              </span>
              <span className="inline-flex items-center rounded-full border border-border bg-canvas px-2.5 py-0.5 text-muted">
                {CONTENT_FORMAT_LABELS[previewItem.format] ?? previewItem.format}
              </span>
              {previewItem.audience ? (
                <span className="inline-flex items-center rounded-full border border-border bg-canvas px-2.5 py-0.5 text-muted">
                  Audiens: {previewItem.audience}
                </span>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted">Saran hook pembuka</p>
              <p className="rounded-[8px] border border-border bg-canvas px-3.5 py-2.5 text-sm leading-relaxed text-ink">
                &ldquo;{previewItem.hook}&rdquo;
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted">Ringkasan konsep</p>
              <p className="text-sm leading-relaxed text-ink/90">
                {previewItem.description}
              </p>
            </div>

            {previewItem.tags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {previewItem.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-border bg-canvas px-2.5 py-0.5 text-xs text-muted"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            ) : null}

            <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPreviewItem(null)}
              >
                Tutup
              </Button>
              {canEdit ? (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={
                    isKeySaved(previewItem.key) ||
                    savingKey === previewItem.key
                  }
                  onClick={() => void handleSaveRecommendation(previewItem)}
                >
                  {isKeySaved(previewItem.key)
                    ? "Sudah tersimpan"
                    : savingKey === previewItem.key
                      ? "Menyimpan..."
                      : "Simpan ke Kotak Ide"}
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </>
  );
}
