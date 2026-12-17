const DEFAULT_BACKEND_URL = "http://127.0.0.1:8000";

export const SSR_HEALTH_TIMEOUT_MS = 5000;

export function getBackendInternalUrl(): string {
  const raw = (process.env.BACKEND_INTERNAL_URL ?? DEFAULT_BACKEND_URL).trim();

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("Invalid BACKEND_INTERNAL_URL configuration.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("BACKEND_INTERNAL_URL must use http or https protocol.");
  }

  return parsed.toString().replace(/\/+$/, "");
}
