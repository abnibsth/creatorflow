import type { StatusTone } from "@/components/ui/status-badge";
import type {
  ContentDeadlineFilter,
  ContentFormat,
  ContentSortOption,
  ContentStage,
  IdeaCategory,
  IdeaDurationBucket,
  IdeaPlatform,
  IdeaPriority,
  IdeaSortOption,
  Platform,
  PublicationStatus,
} from "@/lib/api/types";

export const CONTENT_FORMAT_OPTIONS: ReadonlyArray<{
  value: ContentFormat;
  label: string;
}> = [
  { value: "short_video", label: "Video Pendek" },
  { value: "stickman_animation", label: "Animasi Stickman" },
  { value: "education", label: "Edukasi" },
  { value: "storytelling", label: "Storytelling" },
  { value: "other", label: "Lainnya" },
];

export const CONTENT_FORMAT_LABELS: Record<ContentFormat, string> = {
  short_video: "Video Pendek",
  stickman_animation: "Animasi Stickman",
  education: "Edukasi",
  storytelling: "Storytelling",
  other: "Lainnya",
};

export const PLATFORM_OPTIONS: ReadonlyArray<{
  value: Platform;
  label: string;
  shortLabel: string;
}> = [
  { value: "tiktok", label: "TikTok", shortLabel: "TikTok" },
  { value: "youtube_shorts", label: "YouTube Shorts", shortLabel: "YT Shorts" },
  { value: "instagram_reels", label: "Instagram Reels", shortLabel: "IG Reels" },
];

export const PLATFORM_LABELS: Record<Platform, string> = {
  tiktok: "TikTok",
  youtube_shorts: "YouTube Shorts",
  instagram_reels: "Instagram Reels",
};

export const IDEA_PLATFORM_OPTIONS: ReadonlyArray<{
  value: IdeaPlatform;
  label: string;
  shortLabel: string;
}> = [
  { value: "tiktok", label: "TikTok", shortLabel: "TikTok" },
  { value: "youtube_shorts", label: "YouTube Shorts", shortLabel: "YT Shorts" },
  { value: "instagram_reels", label: "Instagram Reels", shortLabel: "IG Reels" },
  { value: "youtube", label: "YouTube", shortLabel: "YouTube" },
];

export const IDEA_PLATFORM_LABELS: Record<IdeaPlatform, string> = {
  tiktok: "TikTok",
  youtube_shorts: "YouTube Shorts",
  instagram_reels: "Instagram Reels",
  youtube: "YouTube",
};

export const IDEA_CATEGORY_OPTIONS: ReadonlyArray<{
  value: IdeaCategory;
  label: string;
}> = [
  { value: "umum", label: "Umum" },
  { value: "edukasi", label: "Edukasi" },
  { value: "produktivitas", label: "Produktivitas" },
  { value: "storytelling", label: "Storytelling" },
  { value: "animasi", label: "Animasi" },
  { value: "teknologi", label: "Teknologi" },
  { value: "bisnis", label: "Bisnis" },
  { value: "kreativitas", label: "Kreativitas" },
  { value: "gaya_hidup", label: "Gaya Hidup" },
];

export const IDEA_CATEGORY_LABELS: Record<IdeaCategory, string> = {
  umum: "Umum",
  edukasi: "Edukasi",
  produktivitas: "Produktivitas",
  storytelling: "Storytelling",
  animasi: "Animasi",
  teknologi: "Teknologi",
  bisnis: "Bisnis",
  kreativitas: "Kreativitas",
  gaya_hidup: "Gaya Hidup",
};

export const IDEA_PRIORITY_OPTIONS: ReadonlyArray<{
  value: IdeaPriority;
  label: string;
}> = [
  { value: "high", label: "Tinggi" },
  { value: "medium", label: "Sedang" },
  { value: "low", label: "Rendah" },
];

export const IDEA_PRIORITY_LABELS: Record<IdeaPriority, string> = {
  high: "Tinggi",
  medium: "Sedang",
  low: "Rendah",
};

export const IDEA_DURATION_BUCKET_OPTIONS: ReadonlyArray<{
  value: IdeaDurationBucket;
  label: string;
}> = [
  { value: "short", label: "Singkat (< 60 detik)" },
  { value: "medium", label: "Menengah (1–3 menit)" },
  { value: "long", label: "Panjang (3+ menit)" },
];

export const IDEA_SORT_OPTIONS: ReadonlyArray<{
  value: IdeaSortOption;
  label: string;
}> = [
  { value: "updated_desc", label: "Terbaru diubah" },
  { value: "created_desc", label: "Terbaru dibuat" },
  { value: "priority_desc", label: "Prioritas tertinggi" },
  { value: "title_asc", label: "Judul A–Z" },
];

export const CONTENT_DEADLINE_FILTER_OPTIONS: ReadonlyArray<{
  value: ContentDeadlineFilter;
  label: string;
}> = [
  { value: "", label: "Semua tenggat" },
  { value: "overdue", label: "Terlambat" },
  { value: "today", label: "Hari ini" },
  { value: "upcoming", label: "7 hari ke depan" },
  { value: "none", label: "Tanpa tenggat" },
];

export const CONTENT_SORT_OPTIONS: ReadonlyArray<{
  value: ContentSortOption;
  label: string;
}> = [
  { value: "board", label: "Urutan board" },
  { value: "updated_desc", label: "Terbaru diubah" },
  { value: "due_asc", label: "Tenggat terdekat" },
  { value: "priority_desc", label: "Prioritas tertinggi" },
  { value: "title_asc", label: "Judul A–Z" },
];

export interface ChecklistTemplate {
  id: string;
  label: string;
  description: string;
  recommendedFormats: ContentFormat[];
  tasks: string[];
}

export const CHECKLIST_TEMPLATES: ReadonlyArray<ChecklistTemplate> = [
  {
    id: "standard_video",
    label: "Standar Produksi Video",
    description: "Alur lengkap dari riset topik hingga caption dan thumbnail.",
    recommendedFormats: ["short_video", "storytelling", "other"],
    tasks: [
      "Riset topik",
      "Tulis hook dan narasi",
      "Siapkan storyboard",
      "Rekam voice-over",
      "Produksi video",
      "Edit video dan efek suara",
      "Review hasil akhir",
      "Siapkan caption dan thumbnail",
    ],
  },
  {
    id: "stickman_animation",
    label: "Animasi Stickman",
    description: "Fokus pada storyboard adegan, voice-over, dan animasi pose.",
    recommendedFormats: ["stickman_animation"],
    tasks: [
      "Riset topik & referensi visual",
      "Tulis hook dan narasi",
      "Siapkan storyboard adegan",
      "Rekam voice-over",
      "Gambar & animasikan adegan",
      "Edit timing, subtitle & efek suara",
      "Review hasil akhir",
      "Siapkan caption dan thumbnail",
    ],
  },
  {
    id: "education",
    label: "Video Edukasi",
    description: "Cocok untuk konten penjelasan, fakta, dan edukasi ringkas.",
    recommendedFormats: ["education"],
    tasks: [
      "Riset topik & verifikasi poin inti",
      "Tulis hook, penjelasan & CTA",
      "Siapkan slide atau visual pendukung",
      "Rekam audio / kamera",
      "Edit potongan, teks poin & efek suara",
      "Review kejelasan materi",
      "Siapkan caption dan thumbnail",
    ],
  },
  {
    id: "faceless",
    label: "Konten Faceless",
    description: "Berbasis narasi suara, stok B-roll, dan teks dinamis.",
    recommendedFormats: ["short_video", "storytelling"],
    tasks: [
      "Riset topik & sudut pandang",
      "Tulis hook dan narasi",
      "Rekam voice-over",
      "Kumpulkan B-roll & aset visual",
      "Edit ritme visual, subtitle & efek suara",
      "Review hasil akhir",
      "Siapkan caption dan thumbnail",
    ],
  },
  {
    id: "tutorial",
    label: "Tutorial / Walkthrough",
    description: "Untuk demo aplikasi, langkah praktik, atau rekaman layar.",
    recommendedFormats: ["education", "other"],
    tasks: [
      "Tentukan kasus praktik & hasil akhir",
      "Susun urutan langkah & catatan",
      "Rekam layar / demonstrasi",
      "Rekam voice-over penjelas",
      "Edit jeda, zoom area penting & efek suara",
      "Review alur langkah",
      "Siapkan caption dan thumbnail",
    ],
  },
];

export const CONTENT_STAGE_ORDER: readonly ContentStage[] = [
  "draft",
  "scripting",
  "production",
  "review",
  "ready",
  "completed",
];

export const PRE_COMPLETED_STAGES: readonly ContentStage[] = [
  "draft",
  "scripting",
  "production",
  "review",
  "ready",
];

export const CONTENT_STAGE_LABELS: Record<ContentStage, string> = {
  draft: "Draft",
  scripting: "Naskah",
  production: "Produksi",
  review: "Review",
  ready: "Siap",
  completed: "Selesai",
};

export const CONTENT_STAGE_TONES: Record<ContentStage, StatusTone> = {
  draft: "neutral",
  scripting: "accent",
  production: "warning",
  review: "accent",
  ready: "success",
  completed: "success",
};

export function getNextForwardStage(current: ContentStage): ContentStage | null {
  const idx = PRE_COMPLETED_STAGES.indexOf(current);
  if (idx < 0 || idx >= PRE_COMPLETED_STAGES.length - 1) {
    return null;
  }
  return PRE_COMPLETED_STAGES[idx + 1] ?? null;
}

export function getPreviousStages(current: ContentStage): ContentStage[] {
  const idx = PRE_COMPLETED_STAGES.indexOf(current);
  if (idx <= 0) {
    return [];
  }
  return PRE_COMPLETED_STAGES.slice(0, idx);
}

export function getAllowedTransitionTargets(current: ContentStage): ContentStage[] {
  const targets: ContentStage[] = [];
  const next = getNextForwardStage(current);
  if (next) {
    targets.push(next);
  }
  const previous = getPreviousStages(current);
  for (let i = previous.length - 1; i >= 0; i -= 1) {
    targets.push(previous[i]);
  }
  return targets;
}

export function parseTagInput(raw: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const part of raw.split(",")) {
    const cleaned = part.trim().toLowerCase();
    if (!cleaned || seen.has(cleaned)) {
      continue;
    }
    seen.add(cleaned);
    tags.push(cleaned);
    if (tags.length >= 10) {
      break;
    }
  }
  return tags;
}

export function formatDateTimeInTimezone(
  iso: string | null | undefined,
  timezone: string,
): string {
  if (!iso) {
    return "—";
  }

  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return "—";
  }

  try {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: timezone || "Asia/Jakarta",
    }).format(parsed);
  } catch {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(parsed);
  }
}

export function formatShortDateInTimezone(
  iso: string | null | undefined,
  timezone: string,
): string {
  if (!iso) {
    return "Tanpa tenggat";
  }

  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return "Tanpa tenggat";
  }

  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: timezone || "Asia/Jakarta",
    }).format(parsed);
  } catch {
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(parsed);
  }
}

export function isoToLocalDateInput(
  iso: string | null | undefined,
  timezone: string,
): string {
  if (!iso) {
    return "";
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }

  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone: timezone || "Asia/Jakarta",
    });
    return formatter.format(parsed);
  } catch {
    return parsed.toISOString().slice(0, 10);
  }
}

export function localDateInputToIso(dateStr: string): string | null {
  const trimmed = dateStr.trim();
  if (!trimmed) {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    return null;
  }
  return `${match[1]}-${match[2]}-${match[3]}T12:00:00Z`;
}

export const PUBLICATION_STATUS_LABELS: Record<PublicationStatus, string> = {
  draft: "Draf",
  scheduled: "Terjadwal",
  published: "Terbit",
  canceled: "Dibatalkan",
};

export const PUBLICATION_STATUS_TONES: Record<PublicationStatus, StatusTone> = {
  draft: "neutral",
  scheduled: "accent",
  published: "success",
  canceled: "neutral",
};

function getZonedParts(date: Date, timezone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const tz = timezone || "Asia/Jakarta";
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
  } catch {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
  }

  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = Number.parseInt(part.value, 10);
    }
  }

  return {
    year: map.year ?? date.getUTCFullYear(),
    month: map.month ?? date.getUTCMonth() + 1,
    day: map.day ?? date.getUTCDate(),
    hour: (map.hour ?? 0) % 24,
    minute: map.minute ?? 0,
    second: map.second ?? 0,
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function isoToLocalDateTimeInput(
  iso: string | null | undefined,
  timezone: string,
): string {
  if (!iso) {
    return "";
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }
  const p = getZonedParts(parsed, timezone);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}`;
}

// Converts a wall-clock "YYYY-MM-DDTHH:mm" input interpreted in workspace
// timezone (with DST adjustment) into an exact UTC RFC 3339 ISO string.
export function localDateTimeInputToIso(
  localValue: string,
  timezone: string,
): string | null {
  const trimmed = localValue.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(trimmed);
  if (!match) {
    return null;
  }

  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  const hour = Number.parseInt(match[4], 10);
  const minute = Number.parseInt(match[5], 10);

  const desiredWallUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0);
  let candidateMs = desiredWallUtcMs;

  // Two-pass fixed-point adjustment handles standard offsets and DST boundaries.
  for (let i = 0; i < 2; i += 1) {
    const actual = getZonedParts(new Date(candidateMs), timezone);
    const actualWallUtcMs = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second,
    );
    candidateMs += desiredWallUtcMs - actualWallUtcMs;
  }

  const result = new Date(candidateMs);
  if (Number.isNaN(result.getTime())) {
    return null;
  }
  return result.toISOString();
}

export function getLocalDateKeyInTimezone(iso: string, timezone: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }
  const p = getZonedParts(parsed, timezone);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

export function formatTimeOnlyInTimezone(iso: string, timezone: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }
  const p = getZonedParts(parsed, timezone);
  return `${pad2(p.hour)}:${pad2(p.minute)}`;
}

export function formatFullDateInTimezone(date: Date, timezone: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: timezone || "Asia/Jakarta",
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    }).format(date);
  }
}

export function formatIdeaDateInTimezone(
  iso: string | null | undefined,
  timezone: string,
): string {
  if (!iso) {
    return "—";
  }

  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return "—";
  }

  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: timezone || "Asia/Jakarta",
    }).format(parsed);
  } catch {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(parsed);
  }
}

export function getGreetingInTimezone(date: Date, timezone: string): string {
  const { hour } = getZonedParts(date, timezone);
  if (hour >= 4 && hour < 11) {
    return "Selamat pagi";
  }
  if (hour >= 11 && hour < 15) {
    return "Selamat siang";
  }
  if (hour >= 15 && hour < 19) {
    return "Selamat sore";
  }
  return "Selamat malam";
}
