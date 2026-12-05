export type RateLimitConfig = {
  scope: string
  windowSeconds: number
  maxAttempts: number
  blockSeconds: number
}

export type RateLimitDecision = {
  allowed: boolean
  remaining: number
  retryAfterSeconds: number
}

export type RateLimitRpcClient = {
  rpc(
    fn: string,
    args: Record<string, unknown>,
  ): {
    single(): PromiseLike<{ data: unknown; error: unknown }>
  }
}

export async function sha256HexString(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest("SHA-256", bytes)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
}

export function extractClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for") ?? ""
  const firstForwarded = forwarded.split(",")[0]?.trim()
  if (firstForwarded) return firstForwarded

  const realIp = (req.headers.get("x-real-ip") ?? "").trim()
  if (realIp) return realIp

  const cfIp = (req.headers.get("cf-connecting-ip") ?? "").trim()
  if (cfIp) return cfIp

  return "unknown"
}

export async function buildRateLimitBucketKey(scope: string, identifier: string): Promise<string> {
  const normalized = String(identifier ?? "").trim().toLowerCase() || "anonymous"
  const digest = await sha256HexString(`${scope}:${normalized}`)
  return `${scope}:${digest}`
}

export async function checkRateLimit(
  client: RateLimitRpcClient,
  identifier: string,
  config: RateLimitConfig,
): Promise<RateLimitDecision> {
  const bucketKey = await buildRateLimitBucketKey(config.scope, identifier)

  const { data, error } = await client
    .rpc("portal_check_rate_limit", {
      p_bucket_key: bucketKey,
      p_window_seconds: config.windowSeconds,
      p_max_attempts: config.maxAttempts,
      p_block_seconds: config.blockSeconds,
    })
    .single()

  if (error || !data || typeof data !== "object") {
    throw error ?? new Error("Falha ao consultar rate limit.")
  }

  const row = data as {
    allowed?: boolean
    remaining?: number
    retry_after_seconds?: number
  }

  return {
    allowed: Boolean(row.allowed),
    remaining: Number(row.remaining ?? 0),
    retryAfterSeconds: Number(row.retry_after_seconds ?? 0),
  }
}

export function buildRateLimitResponse(
  retryAfterSeconds: number,
  corsHeaders: Record<string, string>,
): Response {
  const safeRetry = Math.max(1, Math.ceil(retryAfterSeconds || 60))
  return new Response(
    JSON.stringify({
      error: "Muitas tentativas em sequencia. Aguarde alguns instantes e tente novamente.",
      retryAfterSeconds: safeRetry,
    }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(safeRetry),
        ...corsHeaders,
      },
    },
  )
}
