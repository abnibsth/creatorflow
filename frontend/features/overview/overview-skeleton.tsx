export function OverviewSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Memuat ringkasan workspace"
      className="space-y-6"
    >
      {/* Greeting row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-4 w-44 animate-pulse rounded bg-border/60" />
          <div className="h-8 w-64 animate-pulse rounded bg-border/70" />
          <div className="h-4 w-72 max-w-full animate-pulse rounded bg-border/50" />
        </div>
        <div className="h-10 w-36 animate-pulse rounded-[10px] bg-border/70" />
      </div>

      {/* 4 KPI cards */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="rounded-[12px] border border-border bg-surface p-5"
          >
            <div className="h-4 w-24 animate-pulse rounded bg-border/60" />
            <div className="mt-3 h-7 w-14 animate-pulse rounded bg-border/70" />
            <div className="mt-2 h-3.5 w-28 animate-pulse rounded bg-border/50" />
          </div>
        ))}
      </div>

      {/* 60/40 Schedule + Pipeline */}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="h-56 animate-pulse rounded-[12px] border border-border bg-surface" />
        <div className="h-56 animate-pulse rounded-[12px] border border-border bg-surface" />
      </div>

      {/* Recent contents */}
      <div className="h-36 animate-pulse rounded-[12px] border border-border bg-surface" />

      {/* 60/40 Activity + Storage */}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="h-36 animate-pulse rounded-[12px] border border-border bg-surface" />
        <div className="h-36 animate-pulse rounded-[12px] border border-border bg-surface" />
      </div>
    </div>
  );
}
