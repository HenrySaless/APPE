export type PortalRole = "student" | "admin"
export type AccountStatus = "active" | "suspended" | "anonymized"

export type AuthenticatedPortalUser = {
  id: string
  nome_completo: string
  email: string
  numero: string
  matricula: string
  metodo_login: string
  account_status?: AccountStatus | string | null
  created_at?: string
  updated_at?: string
}

export type PortalSessionContext = {
  sessionId: string
  expiresAt: string
  token: string
  user: AuthenticatedPortalUser
  roles: PortalRole[]
  isAdmin: boolean
}

export type AuthDbClient = {
  from(table: string): any
}

export function normalizeEmail(value: unknown): string {
  return String(value ?? "").trim().toLowerCase()
}

export function parseAdminEmails(raw?: string | null): string[] {
  return String(raw ?? "")
    .split(",")
    .map((item) => normalizeEmail(item))
    .filter(Boolean)
}

export function extractSessionToken(req: Request): string {
  const portalSession = req.headers.get("x-portal-session") ?? ""
  const authHeader = req.headers.get("Authorization") ?? ""
  const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : ""
  return (portalSession || bearerToken).trim()
}

export function isAccountActive(user: { account_status?: string | null } | null | undefined): boolean {
  if (!user) return false
  const status = user.account_status ?? "active"
  return status === "active"
}

export function resolveEffectiveRoles(params: {
  dbRoles: string[]
  userEmail?: string | null
  adminEmailsFallback?: string[]
  hasAnyDbAdmins?: boolean
}): { roles: PortalRole[]; isAdmin: boolean; usedBootstrapFallback: boolean } {
  const roleSet = new Set<PortalRole>(["student"])

  for (const role of params.dbRoles) {
    if (role === "admin") {
      roleSet.add("admin")
    }
  }

  let usedBootstrapFallback = false
  const email = normalizeEmail(params.userEmail)
  const fallbackList = params.adminEmailsFallback ?? []

  // Bootstrap seguro: so consulta PORTAL_ADMIN_EMAILS se ainda nao houver
  // nenhum admin ativo registrado em portal_user_roles.
  if (!roleSet.has("admin") && !params.hasAnyDbAdmins && email && fallbackList.includes(email)) {
    roleSet.add("admin")
    usedBootstrapFallback = true
  }

  return {
    roles: [...roleSet],
    isAdmin: roleSet.has("admin"),
    usedBootstrapFallback,
  }
}

async function defaultSha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest("SHA-256", bytes)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
}

function readEnv(key: string): string {
  try {
    return (globalThis as { Deno?: { env?: { get(k: string): string | undefined } } }).Deno?.env?.get(key) ?? ""
  } catch {
    return ""
  }
}

export async function loadUserRoles(
  client: AuthDbClient,
  userId: string,
  userEmail: string,
  adminEmailsOverride?: string[],
): Promise<{ roles: PortalRole[]; isAdmin: boolean; usedBootstrapFallback: boolean }> {
  const [{ data: userRolesData, error: userRolesError }, { count: adminCount, error: adminCountError }] = await Promise.all([
    client
      .from("portal_user_roles")
      .select("role_key")
      .eq("user_id", userId)
      .is("revoked_at", null),
    client
      .from("portal_user_roles")
      .select("id", { count: "exact", head: true })
      .eq("role_key", "admin")
      .is("revoked_at", null),
  ])

  if (userRolesError) throw userRolesError
  if (adminCountError) throw adminCountError

  const dbRoles = (userRolesData ?? []).map((row: { role_key: string }) => String(row.role_key))
  const adminEmailsFallback = adminEmailsOverride ?? parseAdminEmails(readEnv("PORTAL_ADMIN_EMAILS"))

  const resolved = resolveEffectiveRoles({
    dbRoles,
    userEmail,
    adminEmailsFallback,
    hasAnyDbAdmins: (adminCount ?? 0) > 0,
  })

  if (resolved.usedBootstrapFallback) {
    // Promove automaticamente o primeiro admin da allowlist legada no banco
    await client
      .from("portal_user_roles")
      .insert({
        user_id: userId,
        role_key: "admin",
        reason: "bootstrap_portal_admin_emails",
      })
      .then(() => undefined, () => undefined)
  }

  return resolved
}

export async function resolveSession(
  req: Request,
  client: AuthDbClient,
  options?: {
    sha256?: (value: string) => Promise<string>
    adminEmails?: string[]
  },
): Promise<{ session: PortalSessionContext | null; accountBlocked: boolean }> {
  const token = extractSessionToken(req)
  if (!token) {
    return { session: null, accountBlocked: false }
  }

  const hashFn = options?.sha256 ?? defaultSha256Hex
  const tokenHash = await hashFn(token)
  const now = new Date().toISOString()

  const { data, error } = await client
    .from("portal_sessions")
    .select(`
      id,
      expires_at,
      portal_users (
        id,
        nome_completo,
        email,
        numero,
        matricula,
        metodo_login,
        account_status,
        created_at,
        updated_at
      )
    `)
    .eq("session_token_hash", tokenHash)
    .gt("expires_at", now)
    .maybeSingle()

  if (error) throw error
  if (!data) {
    return { session: null, accountBlocked: false }
  }

  const user = (Array.isArray(data.portal_users) ? data.portal_users[0] : data.portal_users) as AuthenticatedPortalUser | null
  if (!user) {
    return { session: null, accountBlocked: false }
  }

  if (!isAccountActive(user)) {
    return { session: null, accountBlocked: true }
  }

  const roleInfo = await loadUserRoles(client, user.id, user.email, options?.adminEmails)

  return {
    accountBlocked: false,
    session: {
      sessionId: data.id,
      expiresAt: data.expires_at,
      token,
      user,
      roles: roleInfo.roles,
      isAdmin: roleInfo.isAdmin,
    },
  }
}

export async function requireSession(
  req: Request,
  client: AuthDbClient,
  headers: Record<string, string>,
  options?: {
    sha256?: (value: string) => Promise<string>
    adminEmails?: string[]
  },
): Promise<{ session: PortalSessionContext | null; errorResponse: Response | null }> {
  const { session, accountBlocked } = await resolveSession(req, client, options)

  if (accountBlocked) {
    return {
      session: null,
      errorResponse: new Response(
        JSON.stringify({ error: "Conta suspensa ou desativada. Procure a administracao." }),
        {
          status: 403,
          headers: { "Content-Type": "application/json", ...headers },
        },
      ),
    }
  }

  if (!session) {
    return {
      session: null,
      errorResponse: new Response(
        JSON.stringify({ error: "Sessao invalida. Faca login novamente." }),
        {
          status: 401,
          headers: { "Content-Type": "application/json", ...headers },
        },
      ),
    }
  }

  return { session, errorResponse: null }
}

export async function requireAdmin(
  req: Request,
  client: AuthDbClient,
  headers: Record<string, string>,
  options?: {
    sha256?: (value: string) => Promise<string>
    adminEmails?: string[]
  },
): Promise<{ session: PortalSessionContext | null; errorResponse: Response | null }> {
  const { session, errorResponse } = await requireSession(req, client, headers, options)
  if (errorResponse || !session) {
    return { session: null, errorResponse }
  }

  if (!session.isAdmin) {
    return {
      session,
      errorResponse: new Response(
        JSON.stringify({ error: "Acesso restrito a administradores." }),
        {
          status: 403,
          headers: { "Content-Type": "application/json", ...headers },
        },
      ),
    }
  }

  return { session, errorResponse: null }
}
