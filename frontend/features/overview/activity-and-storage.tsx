import Link from "next/link";
import type { ComponentType } from "react";

import {
  ActivityIcon,
  ArrowRightIcon,
  CalendarIcon,
  ClapperboardIcon,
  FileTextIcon,
  FolderOpenIcon,
  HardDriveIcon,
  LightbulbIcon,
  ListChecksIcon,
  UploadIcon,
  type IconProps,
} from "@/components/ui/icons";
import type { ActivityEntryItem, StorageUsage } from "@/lib/api/types";
import { formatDateTimeInTimezone } from "@/lib/production-meta";
import { formatBytes } from "@/lib/timezones";

interface ActivityAndStorageProps {
  workspaceId: string;
  timezone: string;
  recentActivity: ActivityEntryItem[];
  storage: StorageUsage;
}

function resolveActivityIcon(action: string): ComponentType<IconProps> {
  if (action.startsWith("idea.")) {
    return LightbulbIcon;
  }
  if (action.startsWith("script.")) {
    return FileTextIcon;
  }
  if (action.startsWith("publication.")) {
    return CalendarIcon;
  }
  if (action.startsWith("asset.")) {
    return FolderOpenIcon;
  }
  if (action.startsWith("checklist.")) {
    return ListChecksIcon;
  }
  return ClapperboardIcon;
}

export function ActivityAndStorage({
  workspaceId,
  timezone,
  recentActivity,
  storage,
}: ActivityAndStorageProps) {
  const mediaHref = `/app/${workspaceId}/media`;
  const usedPct =
    storage.quota_bytes > 0
      ? Math.min(100, (storage.used_bytes / storage.quota_bytes) * 100)
      : 0;
  const remainingBytes = Math.max(0, storage.quota_bytes - storage.used_bytes);

  const progressColor =
    usedPct >= 95
      ? "bg-danger"
      : usedPct >= 80
        ? "bg-warning"
        : "bg-app-accent";

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      {/* 7a. Recent workspace activity (60%) */}
      <section
        aria-labelledby="activity-heading"
        className="rounded-[12px] border border-border bg-surface p-5"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <ActivityIcon className="h-[18px] w-[18px] shrink-0 text-muted" />
            <h2
              id="activity-heading"
              className="truncate text-[15px] font-semibold tracking-[-0.01em] text-ink sm:text-base"
            >
              Aktivitas Terbaru
            </h2>
          </div>
        </div>

        {recentActivity.length === 0 ? (
          <div className="mt-4 border-t border-border pt-4">
            <p className="text-sm font-medium text-ink">Belum ada aktivitas</p>
            <p className="mt-0.5 text-[13px] text-muted">
              Pembaruan ide, naskah, media, dan jadwal tayang akan tampil di sini.
            </p>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-border border-t border-border">
            {recentActivity.map((entry) => {
              const Icon = resolveActivityIcon(entry.action);
              return (
                <li
                  key={entry.id}
                  className="flex items-start justify-between gap-3 py-3 last:pb-0"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <Icon className="mt-0.5 h-[18px] w-[18px] shrink-0 text-muted" />
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm leading-snug text-ink">
                        {entry.summary}
                      </p>
                      <p className="text-[13px] text-muted tabular-nums">
                        {entry.actor_name} ·{" "}
                        {formatDateTimeInTimezone(entry.created_at, timezone)}
                      </p>
                    </div>
                  </div>

                  {entry.content_id ? (
                    <Link
                      href={`/app/${workspaceId}/content/${entry.content_id}`}
                      prefetch={false}
                      className="shrink-0 text-[13px] font-medium text-app-accent hover:underline"
                    >
                      Buka
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 7b. Media storage usage (40%) */}
      <section
        aria-labelledby="storage-heading"
        className="rounded-[12px] border border-border bg-surface p-5"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <HardDriveIcon className="h-[18px] w-[18px] shrink-0 text-muted" />
            <h2
              id="storage-heading"
              className="truncate text-[15px] font-semibold tracking-[-0.01em] text-ink sm:text-base"
            >
              Penyimpanan Media
            </h2>
          </div>

          <Link
            href={mediaHref}
            prefetch={false}
            className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-app-accent hover:underline"
          >
            <span>Pustaka</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>

        {storage.used_bytes === 0 ? (
          <div className="mt-4 flex flex-col items-start justify-between gap-3 border-t border-border pt-4 sm:flex-row sm:items-center">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-ink">
                Belum ada media terunggah
              </p>
              <p className="text-[13px] text-muted tabular-nums">
                Kuota tersedia {formatBytes(storage.quota_bytes)}
              </p>
            </div>
            <Link
              href={mediaHref}
              prefetch={false}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[8px] border border-border bg-surface px-3 text-[13px] font-medium text-ink transition-colors hover:bg-canvas"
            >
              <UploadIcon className="h-[18px] w-[18px] text-muted" />
              <span>Unggah</span>
            </Link>
          </div>
        ) : (
          <div className="mt-4 space-y-3 border-t border-border pt-4">
            <div className="flex items-baseline justify-between gap-2 tabular-nums">
              <p className="text-2xl font-semibold tracking-[-0.02em] text-ink">
                {formatBytes(storage.used_bytes)}
              </p>
              <p className="text-[13px] text-muted">
                dari {formatBytes(storage.quota_bytes)} ({Math.round(usedPct)}%)
              </p>
            </div>

            <div
              className="h-2 w-full overflow-hidden rounded-full bg-canvas"
              role="progressbar"
              aria-valuenow={Math.round(usedPct)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Penggunaan penyimpanan media"
            >
              <div
                className={`h-full rounded-full transition-[width] ${progressColor}`}
                style={{ width: `${usedPct}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted tabular-nums">
              <span>
                {typeof storage.assets_count === "number"
                  ? `${storage.assets_count} berkas tersimpan`
                  : "Pustaka privat"}
              </span>
              <span>Tersisa {formatBytes(remainingBytes)}</span>
            </div>

            <div className="pt-1">
              <Link
                href={mediaHref}
                prefetch={false}
                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-[8px] border border-border bg-surface px-3 text-[13px] font-medium text-ink transition-colors hover:bg-canvas"
              >
                <UploadIcon className="h-[18px] w-[18px] text-muted" />
                <span>Unggah media</span>
              </Link>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
