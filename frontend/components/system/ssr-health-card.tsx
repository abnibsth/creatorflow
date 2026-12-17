import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { getServerConnectivitySummary } from "@/lib/api/server";

export async function SsrHealthCard() {
  const { live, ready } = await getServerConnectivitySummary();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Konektivitas Server-Side (SSR Internal)</CardTitle>
        <CardDescription>
          Diambil langsung oleh Server Component melalui <code>BACKEND_INTERNAL_URL</code> server-only tanpa membocorkan alamat internal ke browser.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="divide-y divide-border rounded-[8px] border border-border">
          <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">Proses Backend (Live)</p>
              <p className="text-xs text-muted">
                {live.ok && live.data
                  ? `${live.data.service} · HTTP ${live.status}`
                  : (live.errorMessage ?? "Backend belum merespons.")}
              </p>
            </div>
            <StatusBadge
              tone={live.ok ? "success" : "danger"}
              label={live.ok ? "Terhubung" : (live.errorCode ?? "Gagal")}
            />
          </div>

          <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">Database PostgreSQL (Ready)</p>
              <p className="text-xs text-muted">
                {ready.ok && ready.data
                  ? `Database ${ready.data.checks.database} · HTTP ${ready.status}`
                  : (ready.errorMessage ?? "Database belum terhubung.")}
              </p>
            </div>
            <StatusBadge
              tone={ready.ok ? "success" : "danger"}
              label={ready.ok ? "Siap" : (ready.errorCode ?? "Belum siap")}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
