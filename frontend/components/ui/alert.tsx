export type AlertTone = "success" | "warning" | "danger" | "info";

const ALERT_STYLES: Record<AlertTone, string> = {
  success: "border-success/30 bg-success/5 text-success",
  warning: "border-warning/30 bg-warning/5 text-warning",
  danger: "border-danger/30 bg-danger/5 text-danger",
  info: "border-app-accent/30 bg-app-accent/5 text-app-accent",
};

export function AlertBanner({
  tone,
  title,
  message,
}: {
  tone: AlertTone;
  title?: string;
  message: string;
}) {
  const role = tone === "danger" || tone === "warning" ? "alert" : "status";

  return (
    <div
      role={role}
      className={`rounded-[8px] border px-4 py-3 text-sm ${ALERT_STYLES[tone]}`}
    >
      {title ? <p className="font-semibold">{title}</p> : null}
      <p className={title ? "mt-0.5 text-ink" : "text-ink"}>{message}</p>
    </div>
  );
}
