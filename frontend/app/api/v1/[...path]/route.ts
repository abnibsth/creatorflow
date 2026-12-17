import type { NextRequest } from "next/server";

import { getBackendInternalUrl } from "@/lib/config.server";

const FORWARDED_REQUEST_HEADERS = [
  "accept",
  "accept-language",
  "content-type",
  "cookie",
  "if-modified-since",
  "if-none-match",
  "origin",
  "range",
  "referer",
  "sec-fetch-site",
  "user-agent",
  "x-csrf-token",
  "x-request-id",
  "x-xsrf-token",
] as const;

const STRIPPED_RESPONSE_HEADERS = new Set([
  "connection",
  "content-encoding",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "set-cookie",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

type NodeRequestInit = RequestInit & {
  duplex?: "half";
};

function isSafePathSegments(segments: string[]): boolean {
  if (segments.length === 0) {
    return false;
  }

  return segments.every(
    (segment) =>
      segment.length > 0 &&
      segment !== "." &&
      segment !== ".." &&
      !segment.includes("\\") &&
      !segment.includes("\0"),
  );
}

function jsonError(status: number, code: string, message: string, requestId: string): Response {
  return Response.json(
    {
      error: {
        code,
        message,
        request_id: requestId,
      },
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        "X-Request-Id": requestId,
      },
    },
  );
}

async function proxyToBackend(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
  const { path } = await context.params;

  if (!isSafePathSegments(path)) {
    return jsonError(400, "INVALID_PATH", "Path API tidak valid.", requestId);
  }

  let backendBase: string;
  try {
    backendBase = getBackendInternalUrl();
  } catch {
    return jsonError(500, "PROXY_MISCONFIGURED", "Konfigurasi backend internal tidak valid.", requestId);
  }

  const encodedPath = path.map((segment) => encodeURIComponent(segment)).join("/");
  const upstreamUrl = `${backendBase}/api/v1/${encodedPath}${request.nextUrl.search}`;

  const upstreamHeaders = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) {
      upstreamHeaders.set(name, value);
    }
  }
  upstreamHeaders.set("x-request-id", requestId);

  const host = request.headers.get("host");
  if (host) {
    upstreamHeaders.set("x-forwarded-host", host);
  }
  upstreamHeaders.set("x-forwarded-proto", request.nextUrl.protocol.replace(/:$/, ""));

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const init: NodeRequestInit = {
    method: request.method,
    headers: upstreamHeaders,
    redirect: "manual",
    cache: "no-store",
  };

  if (hasBody && request.body) {
    init.body = request.body;
    init.duplex = "half";
  }

  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrl, init);
  } catch {
    return jsonError(
      502,
      "BACKEND_UNREACHABLE",
      "Backend API tidak dapat dihubungi. Pastikan server Laravel Go berjalan.",
      requestId,
    );
  }

  const hasContentEncoding = upstream.headers.has("content-encoding");
  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (lower === "content-length" && hasContentEncoding) {
      return;
    }
    if (!STRIPPED_RESPONSE_HEADERS.has(lower)) {
      responseHeaders.append(key, value);
    }
  });

  const cookies = upstream.headers.getSetCookie();
  for (const cookie of cookies) {
    responseHeaders.append("set-cookie", cookie);
  }

  if (!responseHeaders.has("cache-control")) {
    responseHeaders.set("cache-control", "no-store");
  }
  if (!responseHeaders.has("x-request-id")) {
    responseHeaders.set("x-request-id", requestId);
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyToBackend(request, context);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyToBackend(request, context);
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyToBackend(request, context);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyToBackend(request, context);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyToBackend(request, context);
}

export async function HEAD(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyToBackend(request, context);
}

export async function OPTIONS(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyToBackend(request, context);
}
