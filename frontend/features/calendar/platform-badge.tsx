import type { Platform, PublicationStatus } from "@/lib/api/types";
import { PLATFORM_LABELS } from "@/lib/production-meta";

const PLATFORM_SHORT: Record<Platform, string> = {
  tiktok: "TikTok",
  youtube_shorts: "YT Shorts",
  instagram_reels: "IG Reels",
};

const PLATFORM_STYLES: Record<Platform, string> = {
  tiktok: "border-ink/15 bg-ink/[0.05] text-ink",
  youtube_shorts: "border-[#B42318]/20 bg-[#B42318]/[0.06] text-[#9A1B12]",
  instagram_reels: "border-[#9D174D]/20 bg-[#9D174D]/[0.06] text-[#831843]",
};

export function PlatformGlyph({
  platform,
  className = "h-3.5 w-3.5 shrink-0",
}: {
  platform: Platform;
  className?: string;
}) {
  if (platform === "tiktok") {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
      >
        <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
      </svg>
    );
  }

  if (platform === "youtube_shorts") {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
      >
        <rect width="18" height="14" x="3" y="5" rx="3.5" />
        <polygon points="10 9.5 15.5 12 10 14.5 10 9.5" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  // Instagram Reels
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect width="18" height="18" x="3" y="3" rx="5" />
      <path d="M3 9h18" />
      <path d="m9 3 2 6" />
      <path d="m15 3 2 6" />
      <polygon points="10.5 12.5 15 15 10.5 17.5 10.5 12.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function PlatformTag({
  platform,
  compact = false,
}: {
  platform: Platform;
  compact?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[5px] border font-medium whitespace-nowrap ${
        compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-xs"
      } ${PLATFORM_STYLES[platform]}`}
    >
      <PlatformGlyph
        platform={platform}
        className={compact ? "h-3 w-3 shrink-0" : "h-3.5 w-3.5 shrink-0"}
      />
      <span>{compact ? PLATFORM_SHORT[platform] : PLATFORM_LABELS[platform]}</span>
    </span>
  );
}

export function publicationStatusMeta(
  status: PublicationStatus,
  isOverdue: boolean,
): {
  label: string;
  dotClass: string;
  textClass: string;
  chipClass: string;
} {
  if (isOverdue) {
    return {
      label: "Terlambat",
      dotClass: "bg-warning",
      textClass: "text-warning",
      chipClass: "border-warning/30 bg-warning/10 text-warning",
    };
  }
  switch (status) {
    case "published":
      return {
        label: "Terbit",
        dotClass: "bg-success",
        textClass: "text-success",
        chipClass: "border-success/25 bg-success/10 text-success",
      };
    case "canceled":
      return {
        label: "Dibatalkan",
        dotClass: "bg-muted/50",
        textClass: "text-muted",
        chipClass: "border-border bg-canvas text-muted",
      };
    case "scheduled":
      return {
        label: "Terjadwal",
        dotClass: "bg-app-accent",
        textClass: "text-app-accent",
        chipClass: "border-app-accent/25 bg-app-accent/10 text-app-accent",
      };
    default:
      return {
        label: "Draf",
        dotClass: "bg-muted/50",
        textClass: "text-muted",
        chipClass: "border-border bg-canvas text-muted",
      };
  }
}
