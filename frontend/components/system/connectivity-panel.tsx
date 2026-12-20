"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ErrorState, LoadingSkeleton } from "@/components/ui/state-panel";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  getHealthLive,
  getHealthReady,
  hasXsrfCookie,
  initCsrfSession,
} from "@/lib/api/client";
import {
  ApiClientError,
  type CsrfHandshakeData,
  type HealthLiveData,
  type HealthReadyData,
} from "@/lib/api/types";

interface CheckOutcome<T> {
  ok: boolean;
  data: T | null;
  errorCode: string | null;
  errorMessage: string | null;
  requestId: string | null;
}

interface DiagnosticsState {
  phase: "loading" | "done";
  live: CheckOutcome<HealthLiveData> | null;
  ready: CheckOutcome<HealthReadyData> | null;
  csrf: CheckOutcome<CsrfHandshakeData> | null;
  xsrfCookiePresent: boolean;
  checkedAt: string | null;
}

async function runSingleCheck<T>(
  fn: () => Promise<T>,
): Promise<CheckOutcome<T>> {
  try {
    const data = await fn();
    return {
      ok: true,
      data,
      errorCode: null,
      errorMessage: null,
      requestId: null,
    };
  } catch (error) {
    if (error instanceof ApiClientError) {
      return {
        ok: false,
        data: null,
        errorCode: error.code,
        errorMessage: error.message,
        requestId: error.requestId ?? null,
      };
    }

    return {
      ok: false,
      data: null,
      errorCode: "UNKNOWN_ERROR",
      errorMessage: "Terjadi kesalahan saat memeriksa konektivitas.",
      requestId: null,
    };
  }
}

async function fetchDiagnostics(
  signal: AbortSignal,
): Promise<DiagnosticsState> {
  const [live, ready, csrf] = await Promise.all([
    runSingleCheck(() => getHealthLive(signal)),
    runSingleCheck(() => getHealthReady(signal)),
    runSingleCheck(() => initCsrfSession(signal)),
  ]);

  return {
    phase: "done",
    live,
    ready,
    csrf,
    xsrfCookiePresent: hasXsrfCookie(),
    checkedAt: new Date().toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
  };
}

export function ConnectivityPanel() {
  const [state, setState] = useState<DiagnosticsState>({
    phase: "loading",
    live: null,
    ready: null,
    csrf: null,
    xsrfCookiePresent: false,
    checkedAt: null,
  });

  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    void fetchDiagnostics(controller.signal).then((nextState) => {
      if (!controller.signal.aborted) {
        setState(nextState);
      }
    });

    return () => {
      controller.abort();
    };
  }, []);

  const handleRefresh = () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    setState((prev) => ({
      ...prev,
      phase: "loading",
    }));

    void fetchDiagnostics(controller.signal).then((nextState) => {
      if (!controller.signal.aborted) {
        setState(nextState);
      }
    });
  };

  const allHealthy =
    state.phase === "done" &&
    Boolean(state.live?.ok) &&
    Boolean(state.ready?.ok) &&
    Boolean(state.csrf?.ok) &&
    state.xsrfCookiePresent;

  return (
    <Card>
      <CardHeader className="sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>Konektivitas Browser via Same-Origin Proxy</CardTitle>
          <CardDescription>
            Menguji jalur <code>/api/v1/*</code> dari browser ke Laravel Go tanpa mengekspos URL internal backend.
          </CardDescription>
        </div>
        <div className="pt-2 sm:pt-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleRefresh}
            disabled={state.phase === "loading"}
          >
            {state.phase === "loading" ? "Memeriksa..." : "Uji ulang koneksi"}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {state.phase === "loading" ? (
          <LoadingSkeleton rows={3} />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-border bg-canvas px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-ink">Status keseluruhan</span>
                <StatusBadge
                  tone={allHealthy ? "success" : "warning"}
                  label={allHealthy ? "Semua jalur aktif" : "Perlu perhatian"}
                />
              </div>
              {state.checkedAt ? (
                <span className="text-xs text-muted tabular-nums">
                  Diperiksa pukul {state.checkedAt}
                </span>
              ) : null}
            </div>

            <div className="divide-y divide-border rounded-[8px] border border-border">
              <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">
                    Liveness API (<code>GET /api/v1/health/live</code>)
                  </p>
                  <p className="text-xs text-muted">
                    {state.live?.ok && state.live.data
                      ? `Layanan ${state.live.data.service} aktif (${state.live.data.timestamp})`
                      : (state.live?.errorMessage ?? "Belum ada respons.")}
                  </p>
                </div>
                <StatusBadge
                  tone={state.live?.ok ? "success" : "danger"}
                  label={state.live?.ok ? "Aktif" : (state.live?.errorCode ?? "Gagal")}
                />
              </div>

              <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">
                    Readiness &amp; PostgreSQL (<code>GET /api/v1/health/ready</code>)
                  </p>
                  <p className="text-xs text-muted">
                    {state.ready?.ok && state.ready.data
                      ? `Database: ${state.ready.data.checks.database} (${state.ready.data.timestamp})`
                      : (state.ready?.errorMessage ?? "Database belum siap.")}
                  </p>
                </div>
                <StatusBadge
                  tone={state.ready?.ok ? "success" : "danger"}
                  label={state.ready?.ok ? "Siap" : (state.ready?.errorCode ?? "Belum siap")}
                />
              </div>

              <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">
                    Cookie Sesi &amp; CSRF (<code>GET /api/v1/auth/csrf</code>)
                  </p>
                  <p className="text-xs text-muted">
                    {state.csrf?.ok && state.xsrfCookiePresent
                      ? "Cookie XSRF-TOKEN berhasil diteruskan same-origin ke browser."
                      : state.csrf?.ok
                        ? "Endpoint merespons 200, tetapi cookie XSRF-TOKEN belum terbaca di browser."
                        : (state.csrf?.errorMessage ?? "Handshake CSRF gagal.")}
                  </p>
                </div>
                <StatusBadge
                  tone={state.csrf?.ok && state.xsrfCookiePresent ? "success" : "warning"}
                  label={
                    state.csrf?.ok && state.xsrfCookiePresent
                      ? "Cookie terverifikasi"
                      : (state.csrf?.errorCode ?? "Belum terverifikasi")
                  }
                />
              </div>
            </div>

            {!state.live?.ok ? (
              <ErrorState
                title="Backend API belum terhubung"
                message={
                  state.live?.errorMessage ??
                  "Pastikan server Laravel Go aktif di port 8000 lalu klik coba lagi."
                }
                requestId={state.live?.requestId}
                onRetry={handleRefresh}
              />
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
