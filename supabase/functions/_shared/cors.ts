const DEFAULT_ALLOWED_ORIGINS = [
  "https://appe.app.br",
  "https://www.appe.app.br",
  "http://127.0.0.1:5500",
  "http://localhost:5500",
  "http://127.0.0.1:5501",
  "http://localhost:5501",
]

const BASE_CORS_HEADERS = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-portal-session",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Vary": "Origin",
}

function readEnv(key: string): string {
  try {
    return (globalThis as { Deno?: { env?: { get(k: string): string | undefined } } }).Deno?.env?.get(key) ?? ""
  } catch {
    return ""
  }
}

export function parseAllowedOrigins(raw?: string | null): string[] {
  const source = typeof raw === "string" && raw.trim().length > 0
    ? raw
    : (readEnv("ALLOWED_ORIGINS") || DEFAULT_ALLOWED_ORIGINS.join(","))

  const origins = new Set<string>()
  for (const item of source.split(",")) {
    const trimmed = item.trim()
    if (!trimmed) continue
    try {
      const parsed = new URL(trimmed)
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        origins.add(parsed.origin)
      }
    } catch {
      // Ignora entradas invalidas na allowlist
    }
  }

  return [...origins]
}

export function isOriginAllowed(origin: string | null, allowedOrigins: string[]): boolean {
  if (!origin) return false
  try {
    const normalized = new URL(origin).origin
    return allowedOrigins.includes(normalized)
  } catch {
    return false
  }
}

export function buildCorsHeaders(req: Request, allowedOriginsOverride?: string[]): Record<string, string> {
  const allowedOrigins = allowedOriginsOverride ?? parseAllowedOrigins()
  const requestOrigin = req.headers.get("Origin")

  if (requestOrigin && isOriginAllowed(requestOrigin, allowedOrigins)) {
    return {
      ...BASE_CORS_HEADERS,
      "Access-Control-Allow-Origin": new URL(requestOrigin).origin,
    }
  }

  return { ...BASE_CORS_HEADERS }
}

export const corsHeaders = {
  ...BASE_CORS_HEADERS,
}

export function handleCors(req: Request, allowedOriginsOverride?: string[]): Response | null {
  if (req.method !== "OPTIONS") return null

  const allowedOrigins = allowedOriginsOverride ?? parseAllowedOrigins()
  const requestOrigin = req.headers.get("Origin")
  const headers = buildCorsHeaders(req, allowedOrigins)

  if (requestOrigin && !isOriginAllowed(requestOrigin, allowedOrigins)) {
    return new Response(JSON.stringify({ error: "Origem nao autorizada." }), {
      status: 403,
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
    })
  }

  return new Response("ok", { headers })
}
