const SENSITIVE_KEY_PATTERN = /(password|pass|hash|token|secret|api[_-]?key|service[_-]?role|authorization)/i

export type AuditOutcome = "success" | "denied" | "error"

export type AuditEntryInput = {
  actorUserId?: string | null
  actorRole: string
  action: string
  entityType: string
  entityId?: string | null
  requestId: string
  reason?: string | null
  beforeData?: Record<string, unknown> | null
  afterData?: Record<string, unknown> | null
  outcome?: AuditOutcome
}

export type AuditClient = {
  from(table: string): {
    insert(row: Record<string, unknown>): PromiseLike<{ error: unknown }> | { error: unknown }
  }
}

export function sanitizeAuditSnapshot(
  data?: Record<string, unknown> | null,
  allowedFields?: string[],
): Record<string, unknown> | null {
  if (!data || typeof data !== "object") return null

  const sanitized: Record<string, unknown> = {}
  const allowSet = allowedFields?.length ? new Set(allowedFields) : null

  for (const [key, value] of Object.entries(data)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) continue
    if (allowSet && !allowSet.has(key)) continue

    if (value && typeof value === "object" && !Array.isArray(value)) {
      sanitized[key] = sanitizeAuditSnapshot(value as Record<string, unknown>)
    } else {
      sanitized[key] = value
    }
  }

  return sanitized
}

export function buildAuditRow(
  input: AuditEntryInput,
  allowedBeforeFields?: string[],
  allowedAfterFields?: string[],
) {
  return {
    actor_user_id: input.actorUserId ?? null,
    actor_role: input.actorRole || "unknown",
    action: input.action,
    entity_type: input.entityType,
    entity_id: input.entityId ?? null,
    request_id: input.requestId,
    reason: input.reason ? String(input.reason).trim().slice(0, 500) : null,
    before_data: sanitizeAuditSnapshot(input.beforeData, allowedBeforeFields),
    after_data: sanitizeAuditSnapshot(input.afterData, allowedAfterFields),
    outcome: input.outcome ?? "success",
  }
}

export async function recordAuditLog(
  client: AuditClient,
  input: AuditEntryInput,
  options?: {
    allowedBeforeFields?: string[]
    allowedAfterFields?: string[]
  },
) {
  const row = buildAuditRow(input, options?.allowedBeforeFields, options?.allowedAfterFields)
  try {
    const { error } = await client.from("portal_audit_logs").insert(row)
    if (error) {
      console.error("Falha ao gravar auditoria:", { requestId: input.requestId, action: input.action })
    }
  } catch {
    console.error("Erro inesperado ao gravar auditoria:", { requestId: input.requestId, action: input.action })
  }
}
