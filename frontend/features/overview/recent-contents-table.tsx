"use client";

import Link from "next/link";

import { useWorkspaceActions } from "@/components/layout/workspace-actions-context";
import { Button } from "@/components/ui/button";
import {
  ArrowRightIcon,
  ClapperboardIcon,
  FileTextIcon,
  PlusIcon,
} from "@/components/ui/icons";
import { StatusBadge } from "@/components/ui/status-badge";
import type { ContentItem } from "@/lib/api/types";
import {
  CONTENT_FORMAT_LABELS,
  CONTENT_STAGE_LABELS,
  CONTENT_STAGE_TONES,
  PLATFORM_OPTIONS,
  formatDateTimeInTimezone,
  formatShortDateInTimezone,
} from "@/lib/production-meta";

interface RecentContentsTableProps {
  workspaceId: string;
  timezone: string;
  items: ContentItem[];
}

const PLATFORM_SHORT = Object.fromEntries(
  PLATFORM_OPTIONS.map((item) => [item.value, item.shortLabel]),
);

export function RecentContentsTable({
  workspaceId,
  timezone,
  items,
}: RecentContentsTableProps) {
  const { canEdit, openQuickCreate } = useWorkspaceActions();
  const contentHref = `/app/${workspaceId}/content`;
  const ideasHref = `/app/${workspaceId}/ideas`;

  return (
    <section
      aria-labelledby="recent-contents-heading"
      className="rounded-[12px] border border-border bg-surface"
    >
      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <div className="flex min-w-0 items-center gap-2">
          <ClapperboardIcon className="h-[18px] w-[18px] shrink-0 text-muted" />
          <h2
            id="recent-contents-heading"
            className="truncate text-[15px] font-semibold tracking-[-0.01em] text-ink sm:text-base"
          >
            Konten Terbaru
          </h2>
        </div>

        <Link
          href={contentHref}
          prefetch={false}
          className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-app-accent hover:underline"
        >
          <span>Semua konten</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-start justify-between gap-3 border-t border-border px-5 py-5 sm:flex-row sm:items-center">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-ink">
              Belum ada konten dalam produksi
            </p>
            <p className="text-[13px] text-muted">
              Buat konten baru atau ubah ide menjadi proyek produksi untuk mulai menulis naskah.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {canEdit ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => openQuickCreate("content")}
              >
                <PlusIcon className="h-4 w-4" />
                <span>Buat konten</span>
              </Button>
            ) : null}
            <Link
              href={ideasHref}
              prefetch={false}
              className="inline-flex h-9 items-center rounded-[8px] border border-border bg-surface px-3 text-[13px] font-medium text-ink transition-colors hover:bg-canvas"
            >
              Buka Kotak Ide
            </Link>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto border-t border-border">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-[13px] font-medium text-muted">
                <th scope="col" className="px-5 py-3">
                  Judul Konten
                </th>
                <th scope="col" className="px-4 py-3">
                  Tahap
                </th>
                <th scope="col" className="hidden px-4 py-3 md:table-cell">
                  Platform
                </th>
                <th scope="col" className="hidden px-4 py-3 sm:table-cell">
                  Tenggat
                </th>
                <th scope="col" className="hidden px-4 py-3 lg:table-cell">
                  Diperbarui
                </th>
                <th scope="col" className="px-5 py-3 text-right">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((item) => (
                <tr
                  key={item.id}
                  className="transition-colors hover:bg-canvas/70"
                >
                  <td className="max-w-[340px] px-5 py-3.5">
                    <Link
                      href={`/app/${workspaceId}/content/${item.id}`}
                      prefetch={false}
                      className="block truncate text-sm font-medium text-ink hover:text-app-accent"
                    >
                      {item.title}
                    </Link>
                    <p className="mt-0.5 text-[13px] text-muted tabular-nums">
                      {CONTENT_FORMAT_LABELS[item.format] ?? item.format}
                      {item.checklist_total > 0
                        ? ` · Checklist ${item.checklist_done}/${item.checklist_total}`
                        : ""}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5">
                    <StatusBadge
                      tone={CONTENT_STAGE_TONES[item.stage]}
                      label={CONTENT_STAGE_LABELS[item.stage]}
                    />
                  </td>
                  <td className="hidden whitespace-nowrap px-4 py-3.5 text-[13px] text-muted md:table-cell">
                    {(item.platforms ?? []).length > 0
                      ? item.platforms
                          .map((p) => PLATFORM_SHORT[p] ?? p)
                          .join(", ")
                      : "—"}
                  </td>
                  <td className="hidden whitespace-nowrap px-4 py-3.5 text-[13px] text-muted tabular-nums sm:table-cell">
                    {item.due_at
                      ? formatShortDateInTimezone(item.due_at, timezone)
                      : "—"}
                  </td>
                  <td className="hidden whitespace-nowrap px-4 py-3.5 text-[13px] text-muted tabular-nums lg:table-cell">
                    {formatDateTimeInTimezone(item.updated_at, timezone)}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-3">
                      <Link
                        href={`/app/${workspaceId}/content/${item.id}?tab=script`}
                        prefetch={false}
                        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted transition-colors hover:text-ink"
                      >
                        <FileTextIcon className="h-4 w-4" />
                        <span>Naskah</span>
                      </Link>
                      <Link
                        href={`/app/${workspaceId}/content/${item.id}`}
                        prefetch={false}
                        className="text-[13px] font-medium text-app-accent hover:underline"
                      >
                        Detail
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
