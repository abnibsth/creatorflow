"use client";

import { useWorkspaceActions } from "@/components/layout/workspace-actions-context";
import { Button } from "@/components/ui/button";
import { PlusIcon } from "@/components/ui/icons";

interface DashboardGreetingProps {
  greeting: string;
  firstName: string;
  formattedDate: string;
  contextLine: string;
}

export function DashboardGreeting({
  greeting,
  firstName,
  formattedDate,
  contextLine,
}: DashboardGreetingProps) {
  const { canEdit, openQuickCreate } = useWorkspaceActions();

  return (
    <section
      aria-label="Sapaan dan aksi utama"
      className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
    >
      <div className="min-w-0 space-y-1">
        <p className="text-[13px] font-medium text-muted">{formattedDate}</p>
        <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-[30px]">
          {greeting}, {firstName}
        </h1>
        <p className="text-sm text-muted">{contextLine}</p>
      </div>

      <div className="shrink-0">
        <Button
          variant="primary"
          size="md"
          disabled={!canEdit}
          title={
            !canEdit
              ? "Peran Viewer tidak dapat membuat konten baru"
              : undefined
          }
          onClick={() => openQuickCreate("content")}
          className="rounded-[10px]"
        >
          <PlusIcon className="h-[18px] w-[18px]" />
          <span>Buat konten</span>
        </Button>
      </div>
    </section>
  );
}
