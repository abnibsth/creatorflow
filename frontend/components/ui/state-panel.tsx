import type { ReactNode } from "react";

import { Button } from "./button";

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Memuat data"
      className="space-y-3"
    >
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="h-11 w-full animate-pulse rounded-[8px] bg-border/60"
        />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-[10px] border border-dashed border-border bg-canvas px-5 py-6">
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      <p className="text-sm text-muted">{description}</p>
      {action ? <div className="pt-2">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title,
  message,
  requestId,
  onRetry,
}: {
  title: string;
  message: string;
  requestId?: string | null;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-[10px] border border-danger/30 bg-danger/5 px-5 py-4"
    >
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-danger">{title}</h3>
        <p className="text-sm text-ink">{message}</p>
        {requestId ? (
          <p className="text-xs text-muted tabular-nums">
            Request ID: {requestId}
          </p>
        ) : null}
      </div>
      {onRetry ? (
        <div>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Coba lagi
          </Button>
        </div>
      ) : null}
    </div>
  );
}
