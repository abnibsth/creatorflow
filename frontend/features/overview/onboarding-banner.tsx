"use client";

import Link from "next/link";
import { useCallback, useState, useSyncExternalStore } from "react";

import { useWorkspaceActions } from "@/components/layout/workspace-actions-context";
import {
  ArrowRightIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  CircleIcon,
  XIcon,
} from "@/components/ui/icons";
import type { OnboardingProgress } from "@/lib/api/types";

const ONBOARDING_EVENT = "creatorflow:onboarding-dismiss-change";

function storageKeyFor(userId: string, workspaceId: string): string {
  return `creatorflow:onboarding-dismissed:${userId}:${workspaceId}`;
}

function subscribeDismiss(key: string, callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => undefined;
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === key) {
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(ONBOARDING_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(ONBOARDING_EVENT, callback);
  };
}

function readDismissed(key: string): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeDismissed(key: string, dismissed: boolean): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    if (dismissed) {
      window.localStorage.setItem(key, "1");
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors in restricted environments.
  }
  window.dispatchEvent(new Event(ONBOARDING_EVENT));
}

function getServerDismissed(): boolean {
  return false;
}

/**
 * Minimal geometric illustration representing CreatorFlow's core creative flow:
 * Idea spark -> Structured script -> Short-form vertical video timeline.
 */
function CreativeWorkflowIllustration() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 336 152"
      fill="none"
      className="h-[138px] w-[306px] shrink-0 select-none xl:h-[152px] xl:w-[336px]"
    >
      {/* Subtle directional connectors: Idea -> Script -> Video */}
      <path
        d="M94 76 H118"
        stroke="#FFFFFF"
        strokeOpacity="0.48"
        strokeWidth="1.5"
        strokeDasharray="3.5 3.5"
        strokeLinecap="round"
      />
      <path
        d="M114 72.5 L118.5 76 L114 79.5"
        stroke="#FFFFFF"
        strokeOpacity="0.55"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M222 76 H246"
        stroke="#FFFFFF"
        strokeOpacity="0.48"
        strokeWidth="1.5"
        strokeDasharray="3.5 3.5"
        strokeLinecap="round"
      />
      <path
        d="M242 72.5 L246.5 76 L242 79.5"
        stroke="#FFFFFF"
        strokeOpacity="0.55"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Card 1: Idea capture card */}
      <rect
        x="8"
        y="30"
        width="86"
        height="92"
        rx="12"
        fill="#FFFFFF"
        fillOpacity="0.12"
        stroke="#FFFFFF"
        strokeOpacity="0.34"
        strokeWidth="1.25"
      />
      <circle cx="30" cy="52" r="10" fill="#D6F65B" />
      <path
        d="M30 47.2V52.5M27.8 55.6H32.2"
        stroke="#141719"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <rect
        x="20"
        y="72"
        width="58"
        height="6"
        rx="3"
        fill="#FFFFFF"
        fillOpacity="0.92"
      />
      <rect
        x="20"
        y="84"
        width="44"
        height="5"
        rx="2.5"
        fill="#FFFFFF"
        fillOpacity="0.55"
      />
      <rect
        x="20"
        y="99"
        width="26"
        height="11"
        rx="5.5"
        fill="#FFFFFF"
        fillOpacity="0.18"
      />
      <rect
        x="50"
        y="99"
        width="28"
        height="11"
        rx="5.5"
        fill="#FFFFFF"
        fillOpacity="0.14"
      />

      {/* Card 2: Structured script sheet */}
      <rect
        x="120"
        y="18"
        width="102"
        height="116"
        rx="12"
        fill="#FFFFFF"
        fillOpacity="0.16"
        stroke="#FFFFFF"
        strokeOpacity="0.42"
        strokeWidth="1.25"
      />
      {/* Hook pill + scene timecode */}
      <rect x="134" y="34" width="36" height="8" rx="4" fill="#D6F65B" />
      <rect
        x="184"
        y="35"
        width="24"
        height="6"
        rx="3"
        fill="#FFFFFF"
        fillOpacity="0.28"
      />
      {/* Script narration lines */}
      <rect
        x="134"
        y="52"
        width="74"
        height="5.5"
        rx="2.75"
        fill="#FFFFFF"
        fillOpacity="0.92"
      />
      <rect
        x="134"
        y="64"
        width="64"
        height="5.5"
        rx="2.75"
        fill="#FFFFFF"
        fillOpacity="0.68"
      />
      <rect
        x="134"
        y="76"
        width="70"
        height="5.5"
        rx="2.75"
        fill="#FFFFFF"
        fillOpacity="0.52"
      />
      {/* Scene block */}
      <rect
        x="134"
        y="92"
        width="74"
        height="26"
        rx="7"
        fill="#FFFFFF"
        fillOpacity="0.14"
        stroke="#FFFFFF"
        strokeOpacity="0.22"
      />
      <circle cx="146" cy="105" r="4" fill="#D6F65B" />
      <rect
        x="155"
        y="100"
        width="42"
        height="4"
        rx="2"
        fill="#FFFFFF"
        fillOpacity="0.86"
      />
      <rect
        x="155"
        y="108"
        width="30"
        height="3.5"
        rx="1.75"
        fill="#FFFFFF"
        fillOpacity="0.5"
      />

      {/* Card 3: Short-form vertical 9:16 video production & timeline */}
      <rect
        x="248"
        y="12"
        width="80"
        height="128"
        rx="12"
        fill="#FFFFFF"
        fillOpacity="0.14"
        stroke="#FFFFFF"
        strokeOpacity="0.4"
        strokeWidth="1.25"
      />
      <rect
        x="258"
        y="22"
        width="60"
        height="76"
        rx="8"
        fill="#065F8F"
        fillOpacity="0.78"
      />
      <circle cx="288" cy="60" r="14" fill="#D6F65B" />
      <path d="M284.5 54L294.5 60L284.5 66V54Z" fill="#141719" />
      {/* Mini timeline & clips */}
      <rect
        x="258"
        y="107"
        width="60"
        height="5"
        rx="2.5"
        fill="#FFFFFF"
        fillOpacity="0.24"
      />
      <rect x="258" y="107" width="36" height="5" rx="2.5" fill="#D6F65B" />
      <rect
        x="258"
        y="118"
        width="26"
        height="7"
        rx="3.5"
        fill="#FFFFFF"
        fillOpacity="0.26"
      />
      <rect
        x="288"
        y="118"
        width="30"
        height="7"
        rx="3.5"
        fill="#FFFFFF"
        fillOpacity="0.18"
      />
    </svg>
  );
}

interface OnboardingBannerProps {
  userId: string;
  workspaceId: string;
  workspaceName: string;
  isEmpty: boolean;
  onboarding: OnboardingProgress;
  firstContentId: string | null;
}

interface StepDefinition {
  id: string;
  label: string;
  done: boolean;
  actionLabel: string;
  href?: string;
  quickCreateMode?: "idea" | "content";
}

export function OnboardingBanner({
  userId,
  workspaceId,
  workspaceName,
  isEmpty,
  onboarding,
  firstContentId,
}: OnboardingBannerProps) {
  const { canEdit, openQuickCreate } = useWorkspaceActions();
  const key = storageKeyFor(userId, workspaceId);

  const subscribe = useCallback(
    (callback: () => void) => subscribeDismiss(key, callback),
    [key],
  );
  const getSnapshot = useCallback(() => readDismissed(key), [key]);

  const dismissed = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerDismissed,
  );

  // Compact by default — users expand the 5-step checklist only when needed.
  const [checklistOpen, setChecklistOpen] = useState(false);

  if (dismissed || onboarding.completed_steps >= onboarding.total_steps) {
    return null;
  }

  const steps: StepDefinition[] = [
    {
      id: "idea",
      label: "Buat ide konten pertama",
      done: onboarding.has_idea,
      actionLabel: "Buat ide",
      quickCreateMode: canEdit ? "idea" : undefined,
      href: `/app/${workspaceId}/ideas`,
    },
    {
      id: "script",
      label: "Tulis naskah pertama",
      done: onboarding.has_script,
      actionLabel: "Tulis naskah",
      href: firstContentId
        ? `/app/${workspaceId}/content/${firstContentId}?tab=script`
        : `/app/${workspaceId}/content?stage=scripting&view=list`,
    },
    {
      id: "content",
      label: "Buat item produksi",
      done: onboarding.has_content,
      actionLabel: "Buat konten",
      quickCreateMode: canEdit ? "content" : undefined,
      href: `/app/${workspaceId}/content`,
    },
    {
      id: "schedule",
      label: "Jadwalkan publikasi",
      done: onboarding.has_scheduled,
      actionLabel: "Jadwalkan",
      href: `/app/${workspaceId}/calendar`,
    },
    {
      id: "publish",
      label: "Konfirmasi konten terbit pertama",
      done: onboarding.has_published,
      actionLabel: "Catat terbit",
      href: `/app/${workspaceId}/calendar`,
    },
  ];

  const nextStep = steps.find((step) => !step.done) ?? steps[0];
  const progressPct = Math.round(
    (onboarding.completed_steps / Math.max(1, onboarding.total_steps)) * 100,
  );

  const renderPrimaryNextAction = (variant: "lime" | "link") => {
    const className =
      variant === "lime"
        ? "inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-lime px-3.5 text-sm font-medium text-ink transition-all hover:brightness-95 cursor-pointer"
        : "inline-flex items-center gap-1 text-[13px] font-medium text-app-accent hover:underline cursor-pointer";

    if (nextStep.quickCreateMode) {
      return (
        <button
          type="button"
          onClick={() => openQuickCreate(nextStep.quickCreateMode)}
          className={className}
        >
          <span>{nextStep.actionLabel}</span>
          <ArrowRightIcon className="h-4 w-4" />
        </button>
      );
    }

    return (
      <Link
        href={nextStep.href ?? `/app/${workspaceId}/content`}
        className={className}
      >
        <span>{nextStep.actionLabel}</span>
        <ArrowRightIcon className="h-4 w-4" />
      </Link>
    );
  };

  const renderChecklistDrawer = () => (
    <ol className="divide-y divide-border border-t border-border bg-surface px-5 py-1">
      {steps.map((step, index) => (
        <li
          key={step.id}
          className="flex items-center justify-between gap-3 py-2.5"
        >
          <div className="flex min-w-0 items-center gap-3">
            {step.done ? (
              <CheckCircle2Icon className="h-[18px] w-[18px] shrink-0 text-success" />
            ) : (
              <CircleIcon className="h-[18px] w-[18px] shrink-0 text-border" />
            )}
            <span
              className={`truncate text-sm ${
                step.done
                  ? "text-muted line-through"
                  : "font-medium text-ink"
              }`}
            >
              <span className="mr-1.5 text-[13px] text-muted tabular-nums">
                {index + 1}.
              </span>
              {step.label}
            </span>
          </div>

          {step.done ? (
            <span className="shrink-0 text-[13px] font-medium text-success">
              Selesai
            </span>
          ) : step.quickCreateMode ? (
            <button
              type="button"
              onClick={() => openQuickCreate(step.quickCreateMode)}
              className="shrink-0 text-[13px] font-medium text-app-accent hover:underline cursor-pointer"
            >
              {step.actionLabel}
            </button>
          ) : (
            <Link
              href={step.href ?? `/app/${workspaceId}/content`}
              className="shrink-0 text-[13px] font-medium text-app-accent hover:underline"
            >
              {step.actionLabel}
            </Link>
          )}
        </li>
      ))}
    </ol>
  );

  // Returning workspace with partial onboarding: sleek single-row collapsible strip
  if (!isEmpty) {
    return (
      <section
        aria-label="Panduan awal workspace"
        className="overflow-hidden rounded-[10px] border border-border bg-surface"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <span className="inline-flex items-center rounded-full bg-lime px-2.5 py-0.5 text-xs font-semibold text-ink tabular-nums">
              {onboarding.completed_steps}/{onboarding.total_steps} selesai
            </span>
            <p className="text-sm text-ink">
              <span className="text-muted">Langkah berikutnya:</span>{" "}
              <span className="font-medium">{nextStep.label}</span>
            </p>
            {renderPrimaryNextAction("link")}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              aria-expanded={checklistOpen}
              onClick={() => setChecklistOpen((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1.5 text-[13px] font-medium text-muted transition-colors hover:bg-canvas hover:text-ink cursor-pointer"
            >
              <span>{checklistOpen ? "Tutup langkah" : "Lihat langkah"}</span>
              <ChevronDownIcon
                className={`h-4 w-4 transition-transform ${
                  checklistOpen ? "rotate-180" : ""
                }`}
              />
            </button>
            <button
              type="button"
              onClick={() => writeDismissed(key, true)}
              aria-label="Sembunyikan panduan awal"
              title="Sembunyikan panduan awal"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-muted transition-colors hover:bg-canvas hover:text-ink cursor-pointer"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        {checklistOpen ? renderChecklistDrawer() : null}
      </section>
    );
  }

  // First-time empty workspace: compact branded welcome panel with sky-blue canvas,
  // restrained lime accent, creative workflow illustration, and collapsible checklist.
  return (
    <section
      aria-label="Selamat datang di CreatorFlow"
      className="overflow-hidden rounded-[12px] border border-app-accent/25 bg-surface"
    >
      <div className="flex flex-col justify-between gap-5 bg-app-accent px-5 py-5 text-white md:flex-row md:items-center sm:px-6">
        <div className="min-w-0 max-w-xl space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center rounded-full bg-lime px-2.5 py-0.5 text-xs font-semibold text-ink tabular-nums">
              {onboarding.completed_steps}/{onboarding.total_steps} langkah
            </span>
            <span className="text-[13px] text-white/80">
              Mulai alur kreatif di {workspaceName}
            </span>
          </div>

          <div className="space-y-1">
            <h2 className="text-lg font-semibold tracking-[-0.015em] text-white sm:text-xl">
              Dari ide pertama sampai jadwal tayang, semua rapi di satu tempat.
            </h2>
            <p className="text-sm text-white/85">
              Langkah berikutnya:{" "}
              <span className="font-medium text-white">{nextStep.label}</span>
            </p>
          </div>

          <div className="max-w-xs space-y-1.5">
            <div className="flex items-center justify-between text-xs text-white/80 tabular-nums">
              <span>Progres persiapan</span>
              <span className="font-medium text-white">{progressPct}%</span>
            </div>
            <div
              className="h-1.5 w-full overflow-hidden rounded-full bg-white/20"
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Progres persiapan workspace"
            >
              {progressPct > 0 ? (
                <div
                  className="h-full rounded-full bg-lime transition-[width] duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {renderPrimaryNextAction("lime")}

            <button
              type="button"
              aria-expanded={checklistOpen}
              onClick={() => setChecklistOpen((prev) => !prev)}
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-white/15 px-3 text-[13px] font-medium text-white transition-colors hover:bg-white/25 cursor-pointer"
            >
              <span>
                {checklistOpen ? "Tutup checklist" : "Lihat 5 langkah"}
              </span>
              <ChevronDownIcon
                className={`h-4 w-4 transition-transform ${
                  checklistOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => writeDismissed(key, true)}
              className="inline-flex h-9 items-center gap-1 rounded-[8px] px-2.5 text-[13px] font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <span>Sembunyikan</span>
            </button>
          </div>
        </div>

        <div className="hidden shrink-0 md:block">
          <CreativeWorkflowIllustration />
        </div>
      </div>

      {checklistOpen ? renderChecklistDrawer() : null}
    </section>
  );
}
