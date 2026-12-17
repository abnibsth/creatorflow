import Link from "next/link";
import type { ComponentType } from "react";

import {
  ArrowRightIcon,
  CalendarClockIcon,
  CheckCircle2Icon,
  ClapperboardIcon,
  LightbulbIcon,
  type IconProps,
} from "@/components/ui/icons";

interface KpiCardsProps {
  workspaceId: string;
  totalIdeas: number;
  ideasUnconverted: number;
  activeProduction: number;
  readyCount: number;
  scheduledCount: number;
  overdueCount: number;
  publishedCount: number;
}

interface KpiMetricItem {
  label: string;
  value: number;
  detail: string;
  detailTone: "muted" | "warning";
  href: string;
  icon: ComponentType<IconProps>;
}

export function KpiCards({
  workspaceId,
  totalIdeas,
  ideasUnconverted,
  activeProduction,
  readyCount,
  scheduledCount,
  overdueCount,
  publishedCount,
}: KpiCardsProps) {
  const metrics: KpiMetricItem[] = [
    {
      label: "Ide tersimpan",
      value: totalIdeas,
      detail:
        totalIdeas > 0
          ? `${ideasUnconverted} belum diproduksi`
          : "Belum ada ide",
      detailTone: "muted",
      href: `/app/${workspaceId}/ideas?status=active`,
      icon: LightbulbIcon,
    },
    {
      label: "Dalam produksi",
      value: activeProduction,
      detail:
        activeProduction > 0
          ? readyCount > 0
            ? `${readyCount} siap dijadwalkan`
            : "Sedang dikerjakan"
          : "Belum ada produksi",
      detailTone: "muted",
      href: `/app/${workspaceId}/content`,
      icon: ClapperboardIcon,
    },
    {
      label: "Terjadwal",
      value: scheduledCount,
      detail:
        overdueCount > 0
          ? `${overdueCount} melewati jadwal`
          : scheduledCount > 0
            ? "Menunggu tayang"
            : "Belum terjadwal",
      detailTone: overdueCount > 0 ? "warning" : "muted",
      href: `/app/${workspaceId}/calendar?status=scheduled`,
      icon: CalendarClockIcon,
    },
    {
      label: "Terbit",
      value: publishedCount,
      detail: publishedCount > 0 ? "Sudah tayang" : "Belum ada terbitan",
      detailTone: "muted",
      href: `/app/${workspaceId}/calendar?status=published`,
      icon: CheckCircle2Icon,
    },
  ];

  return (
    <section
      aria-label="Ringkasan metrik konten"
      className="grid grid-cols-2 gap-4 xl:grid-cols-4"
    >
      {metrics.map((metric) => {
        const Icon = metric.icon;
        return (
          <Link
            key={metric.label}
            href={metric.href}
            prefetch={false}
            className="group flex flex-col justify-between rounded-[12px] border border-border bg-surface p-4 transition-colors hover:border-app-accent/45 hover:bg-surface sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-muted group-hover:text-ink transition-colors">
                {metric.label}
              </span>
              <Icon className="h-[18px] w-[18px] shrink-0 text-muted transition-colors group-hover:text-app-accent" />
            </div>

            <div className="mt-3 flex items-end justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <p className="text-[28px] font-semibold leading-none tracking-[-0.02em] text-ink tabular-nums">
                  {metric.value.toLocaleString("id-ID")}
                </p>
                <p
                  className={`truncate text-[13px] tabular-nums ${
                    metric.detailTone === "warning"
                      ? "font-medium text-warning"
                      : "text-muted"
                  }`}
                >
                  {metric.detail}
                </p>
              </div>
              <ArrowRightIcon className="h-4 w-4 shrink-0 text-muted/0 transition-all group-hover:translate-x-0.5 group-hover:text-app-accent" />
            </div>
          </Link>
        );
      })}
    </section>
  );
}
