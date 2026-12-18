declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void }

import { adminClient, jsonResponse, sha256Hex } from "../_shared/db.ts"
import { buildCorsHeaders, handleCors, isOriginAllowed, parseAllowedOrigins } from "../_shared/cors.ts"
import { escapeHtml, sendTransactionalEmail } from "../_shared/email.ts"
import {
  isAccountActive,
  loadUserRoles,
  requireAdmin,
  requireSession,
  resolveSession,
} from "../_shared/auth.ts"
import { recordAuditLog } from "../_shared/audit.ts"
import { wakeNotificationOutbox } from "../_shared/outbox.ts"
import { newPasswordValidationMessage, validateNewPassword } from "../_shared/password-policy.ts"
import {
  buildRateLimitResponse,
  checkRateLimit,
  extractClientIp,
} from "../_shared/rate-limit.ts"

const SESSION_DAYS = 7
const PASSWORD_RESET_TOKEN_MINUTES = 45
const MATRICULA_PATTERN = /^\d{9}\/\d{2}$/
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PASSWORD_HASH_ITERATIONS = 120000

type PortalUser = {
  id: string
  nome_completo: string
  email: string
  numero: string
  matricula: string
  metodo_login: string
  account_status?: string | null
  created_at: string
  updated_at: string
}

type PortalUserRow = PortalUser & {
  password_hash?: string | null
}

type PortalCourse = {
  id: string
  title: string
  description: string
  summary?: string | null
  objective_general?: string | null
  program_content?: string | null
  instructors?: string | null
  workload_hours?: number | null
  syllabus_pending?: boolean
  slug?: string | null
  sessions?: Array<{ id: string; starts_at: string; ends_at: string; location: string | null; sort_order: number }>
  instructor_name: string
  starts_at: string
  modality: "online" | "presencial" | "ambos"
  location: string | null
  status: "aberto" | "encerrado"
  capacity_limit: number | null
  created_at: string
  updated_at: string
}

function normalizeEmail(value: unknown) {
  return String(value ?? "").trim().toLowerCase()
}

function normalizeText(value: unknown) {
  return String(value ?? "").trim()
}

function slugifyEmentaId(value: string) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

function parseMeetingUrl(value: unknown): { url: string | null; invalid: boolean } {
  const raw = normalizeText(value)
  if (!raw) return { url: null, invalid: false }
  try {
    const parsed = new URL(raw)
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return { url: parsed.toString(), invalid: false }
    }
    return { url: null, invalid: true }
  } catch {
    return { url: null, invalid: true }
  }
}

function isAuthUserAlreadyRegistered(error: unknown) {
  const message = typeof error === "object" && error !== null && "message" in error
    ? String(error.message).toLowerCase()
    : ""

  return message.includes("already been registered")
    || message.includes("already registered")
    || message.includes("user already registered")
    || message.includes("duplicate key")
}

function enrichProfile(profile: PortalUser, isAdmin = false, roles: string[] = ["student"]) {
  return {
    ...profile,
    roles,
    isAdmin,
  }
}

function getLoginMethodLabel(method?: string | null) {
  if (method === "gmail") return "gmail"
  if (method === "dados") return "dados"
  return "senha"
}

function isUniqueViolation(error: unknown, constraint: string) {
  const message = typeof error === "object" && error !== null && "message" in error
    ? String(error.message)
    : ""
  return message.includes(constraint) || message.includes("duplicate key")
}

function getConflictMessage(emailConflict: { id: string } | undefined, matriculaConflict: { id: string } | undefined) {
  if (emailConflict) return "Este email ja esta cadastrado."
  if (matriculaConflict) return "Esta matricula ja esta cadastrada."
  return null
}

function getConflictMessageFromError(error: unknown) {
  if (isUniqueViolation(error, "portal_users_email_exact_unique") || isUniqueViolation(error, "portal_users_email_unique")) {
    return "Este email ja esta cadastrado."
  }

  if (isUniqueViolation(error, "portal_users_matricula_unique")) {
    return "Esta matricula ja esta cadastrada."
  }

  return null
}

function validateRegistrationInput(payload: {
  nomeCompleto: string
  email: string
  numero: string
  matricula: string
  password: string
  confirmPassword: string
}) {
  if (!payload.nomeCompleto || !payload.email || !payload.numero || !payload.matricula || !payload.password || !payload.confirmPassword) {
    return "Preencha todos os campos do cadastro."
  }

  if (!EMAIL_PATTERN.test(payload.email)) {
    return "Informe um email valido."
  }

  if (!MATRICULA_PATTERN.test(payload.matricula)) {
    return "Use o formato 123456789/01 para a matricula."
  }

  if (!validateNewPassword(payload.password)) {
    return newPasswordValidationMessage()
  }

  if (payload.password !== payload.confirmPassword) {
    return "As senhas nao coincidem."
  }

  return null
}

function bytesToHex(bytes: Uint8Array) {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
}

function hexToBytes(hex: string) {
  const pairs = hex.match(/.{1,2}/g) ?? []
  return new Uint8Array(pairs.map((pair) => Number.parseInt(pair, 16)))
}

async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  )

  const derivedBits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt,
    iterations: PASSWORD_HASH_ITERATIONS,
    hash: "SHA-256",
  }, keyMaterial, 256)

  const digest = new Uint8Array(derivedBits)
  return `pbkdf2_sha256$${PASSWORD_HASH_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(digest)}`
}

async function verifyPassword(password: string, passwordHash: string) {
  const [algorithm, iterationsRaw, saltHex, digestHex] = passwordHash.split("$")
  if (algorithm !== "pbkdf2_sha256" || !iterationsRaw || !saltHex || !digestHex) {
    return false
  }

  const iterations = Number.parseInt(iterationsRaw, 10)
  if (!Number.isFinite(iterations) || iterations <= 0) {
    return false
  }

  const salt = hexToBytes(saltHex)
  const expectedDigest = hexToBytes(digestHex)
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  )

  const derivedBits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt,
    iterations,
    hash: "SHA-256",
  }, keyMaterial, expectedDigest.byteLength * 8)

  const actualDigest = new Uint8Array(derivedBits)
  if (actualDigest.byteLength !== expectedDigest.byteLength) {
    return false
  }

  let mismatch = 0
  for (let index = 0; index < actualDigest.length; index += 1) {
    mismatch |= actualDigest[index] ^ expectedDigest[index]
  }

  return mismatch === 0
}

async function findUserConflicts(email: string, matricula: string, ignoreUserId?: string) {
  const { data, error } = await adminClient
    .from("portal_users")
    .select("id, email, matricula, password_hash")
    .or(`email.eq.${email},matricula.eq.${matricula}`)

  if (error) throw error

  const rows = (data ?? []).filter((item) => item.id !== ignoreUserId)
  const emailConflict = rows.find((item) => normalizeEmail(item.email) === email)
  const matriculaConflict = rows.find((item) => item.matricula === matricula)

  return { emailConflict, matriculaConflict }
}

async function fetchPortalUserByEmail(email: string) {
  const { data, error } = await adminClient
    .from("portal_users")
    .select("id, nome_completo, email, numero, matricula, metodo_login, account_status, created_at, updated_at, password_hash")
    .eq("email", email)
    .maybeSingle()

  if (error) throw error
  return data as PortalUserRow | null
}

function getPortalSiteUrl(req?: Request) {
  const siteUrl = normalizeText(Deno.env.get("SITE_URL"))
  if (siteUrl) return siteUrl

  const origin = req?.headers.get("Origin") ?? null
  if (origin && isOriginAllowed(origin, parseAllowedOrigins())) {
    return new URL(origin).origin
  }

  return "https://appe.app.br"
}

function getPasswordRecoveryRedirectUrl(req?: Request) {
  const explicitRedirect = normalizeText(Deno.env.get("PASSWORD_RECOVERY_REDIRECT_URL"))
  if (explicitRedirect) return explicitRedirect

  return new URL("/update-password/", getPortalSiteUrl(req)).toString()
}

function createRandomToken() {
  return `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll("-", "")
}

async function createPasswordResetLink(user: PortalUserRow, req?: Request) {
  const redirectUrl = getPasswordRecoveryRedirectUrl(req)

  const token = createRandomToken()
  const tokenHash = await sha256Hex(token)
  const expiresAt = new Date(Date.now() + PASSWORD_RESET_TOKEN_MINUTES * 60 * 1000)

  const { error: cleanupError } = await adminClient
    .from("portal_password_reset_tokens")
    .delete()
    .eq("user_id", user.id)
    .eq("purpose", "password_reset")
    .is("used_at", null)

  if (cleanupError) throw cleanupError

  const { error } = await adminClient.from("portal_password_reset_tokens").insert({
    user_id: user.id,
    token_hash: tokenHash,
    purpose: "password_reset",
    expires_at: expiresAt.toISOString(),
  })

  if (error) throw error

  const actionUrl = new URL(redirectUrl)
  actionUrl.searchParams.set("token", token)
  return actionUrl.toString()
}

async function sendPasswordRecoveryEmail(user: PortalUserRow, req?: Request) {
  const actionLink = await createPasswordResetLink(user, req)

  const html = `
    <div style="font-family: Arial, sans-serif; color: #1a1a2e; line-height: 1.6;">
      <h2>Redefinicao de senha - APPE</h2>
      <p>Ola, ${escapeHtml(user.nome_completo)}.</p>
      <p>Recebemos uma solicitacao para redefinir a senha do seu acesso ao portal APPE.</p>
      <p>
        <a href="${escapeHtml(actionLink)}" target="_blank" rel="noreferrer" style="display:inline-block;padding:12px 20px;background:#1a1a2e;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;">
          Redefinir senha
        </a>
      </p>
      <p>Se o botao acima nao funcionar, copie e cole este link no navegador:</p>
      <p><a href="${escapeHtml(actionLink)}" target="_blank" rel="noreferrer">${escapeHtml(actionLink)}</a></p>
      <p>Se voce nao pediu esta alteracao, ignore este email.</p>
      <p>Academia de Policia Penal de Pernambuco</p>
    </div>
  `

  const text = [
    "Redefinicao de senha - APPE",
    `Ola, ${user.nome_completo}.`,
    "Recebemos uma solicitacao para redefinir a senha do seu acesso ao portal APPE.",
    `Use este link para continuar: ${actionLink}`,
    "Se voce nao pediu esta alteracao, ignore este email.",
  ].join("\n\n")

  const emailResult = await sendTransactionalEmail({
    to: [{ email: user.email, name: user.nome_completo }],
    subject: "Redefinicao de senha - APPE",
    html,
    text,
    tags: ["password-recovery"],
  })

  if (!emailResult.delivered) {
    throw new Error("Falha ao enviar email de recuperacao.")
  }

  return emailResult
}

async function verifyPasswordResetToken(token: string) {
  const tokenHash = await sha256Hex(token)
  const { data, error } = await adminClient
    .from("portal_password_reset_tokens")
    .select("id, user_id, expires_at, used_at")
    .eq("token_hash", tokenHash)
    .eq("purpose", "password_reset")
    .maybeSingle()

  if (error) throw error
  if (!data || data.used_at) return null
  if (new Date(data.expires_at).getTime() <= Date.now()) return null

  return data as { id: string; user_id: string; expires_at: string; used_at: string | null }
}

async function resetPasswordWithToken(token: string, password: string) {
  const passwordHash = await hashPassword(password)
  const { data, error } = await adminClient.rpc("portal_reset_password", {
    p_token_hash: await sha256Hex(token),
    p_password_hash: passwordHash,
  })

  if (error) throw error
  if (!data) {
    return { ok: false, status: 401, message: "O link de recuperacao expirou ou nao e mais valido. Solicite um novo email." }
  }

  return { ok: true }
}

async function getSupabaseUserFromRequest(req: Request) {
  const authHeader = req.headers.get("Authorization") ?? ""
  const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : ""
  if (!accessToken) return null

  const { data, error } = await adminClient.auth.getUser(accessToken)
  if (error) throw error
  if (!data.user?.email) return null

  return data.user
}

async function cleanupExpiredSessions(userId?: string) {
  const query = adminClient
    .from("portal_sessions")
    .delete()
    .lt("expires_at", new Date().toISOString())

  if (userId) {
    query.eq("user_id", userId)
  }

  const { error } = await query
  if (error) throw error
}

async function createSession(userId: string) {
  await cleanupExpiredSessions(userId)

  const token = crypto.randomUUID() + crypto.randomUUID().replaceAll("-", "")
  const tokenHash = await sha256Hex(token)
  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + SESSION_DAYS)

  const { error } = await adminClient.from("portal_sessions").insert({
    user_id: userId,
    session_token_hash: tokenHash,
    expires_at: expiresAt.toISOString(),
  })

  if (error) throw error

  return { token, expiresAt: expiresAt.toISOString() }
}

async function requireAdminWithAudit(
  req: Request,
  action: string,
  requestId: string,
  headers: Record<string, string>,
) {
  const result = await requireAdmin(req, adminClient, headers, { sha256: sha256Hex })
  if (result.errorResponse && result.session) {
    await recordAuditLog(adminClient, {
      actorUserId: result.session.user.id,
      actorRole: result.session.isAdmin ? "admin" : "student",
      action,
      entityType: "admin_endpoint",
      requestId,
      outcome: "denied",
    })
  }
  return result
}

async function enforceRateLimit(
  identifier: string,
  config: { scope: string; windowSeconds: number; maxAttempts: number; blockSeconds: number },
  headers: Record<string, string>,
): Promise<Response | null> {
  try {
    const decision = await checkRateLimit(adminClient, identifier, config)
    if (!decision.allowed) {
      return buildRateLimitResponse(decision.retryAfterSeconds, headers)
    }
  } catch (error) {
    console.error("Falha ao verificar rate limit:", { scope: config.scope, error })
  }
  return null
}

async function loadEnrollments(userId: string) {
  const { data, error } = await adminClient
    .from("course_enrollments")
    .select("course_id, course_title, course_mode, course_date, google_calendar_url, created_at")
    .eq("user_id", userId)
    .eq("status", "active")
    .order("created_at", { ascending: false })

  if (error) throw error
  const rows = data ?? []
  if (!rows.length) return []

  const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  const courseIds = [...new Set(rows.map((item) => item.course_id).filter((id) => UUID_PATTERN.test(String(id || ""))))]
  if (!courseIds.length) return []

  const { data: activeCourses, error: coursesError } = await adminClient
    .from("portal_courses")
    .select("id, starts_at, meeting_url, location")
    .in("id", courseIds)
    .is("archived_at", null)

  if (coursesError) throw coursesError
  const courseMap = new Map((activeCourses ?? []).map((c) => [c.id, c]))
  return rows
    .filter((item) => courseMap.has(item.course_id))
    .map((item) => {
      const course = courseMap.get(item.course_id)
      return {
        ...item,
        starts_at: course?.starts_at ?? null,
        meeting_url: course?.meeting_url ?? null,
        course_location: course?.location ?? null,
      }
    })
}

async function loadWaitlist(userId: string) {
  const { data: rows, error } = await adminClient
    .from("course_waitlist")
    .select("id, course_id, created_at")
    .eq("user_id", userId)
    .eq("status", "waiting")
    .order("created_at", { ascending: true })

  if (error) throw error
  if (!rows?.length) return []

  const courseIds = [...new Set(rows.map((r) => r.course_id))]
  const [coursesRes, queueRes] = await Promise.all([
    adminClient
      .from("portal_courses")
      .select("id, title, modality, starts_at")
      .in("id", courseIds)
      .eq("publication_status", "published")
      .is("archived_at", null),
    adminClient
      .from("course_waitlist")
      .select("id, course_id, created_at")
      .in("course_id", courseIds)
      .eq("status", "waiting")
      .order("created_at", { ascending: true }),
  ])

  if (coursesRes.error) throw coursesRes.error
  if (queueRes.error) throw queueRes.error

  const courseMap = new Map((coursesRes.data ?? []).map((c) => [c.id, c]))
  const positionByWaitlistId = new Map<string, number>()
  const countsByCourse = new Map<string, number>()
  for (const item of queueRes.data ?? []) {
    const pos = (countsByCourse.get(item.course_id) ?? 0) + 1
    countsByCourse.set(item.course_id, pos)
    positionByWaitlistId.set(item.id, pos)
  }

  return rows
    .filter((row) => courseMap.has(row.course_id))
    .map((row) => {
      const course = courseMap.get(row.course_id)!
      return {
        id: row.id,
        course_id: row.course_id,
        course_title: course.title,
        course_mode: course.modality,
        starts_at: course.starts_at,
        position: positionByWaitlistId.get(row.id) ?? 1,
        created_at: row.created_at,
      }
    })
}

async function loadCourses() {
  const [coursesResult, enrollmentsResult] = await Promise.all([
    adminClient
      .from("portal_courses")
      .select("id,title,description,summary,objective_general,program_content,instructors,workload_hours,syllabus_pending,slug,instructor_name,starts_at,modality,location,status,capacity_limit,publication_status,created_at,updated_at")
      .eq("publication_status", "published")
      .is("archived_at", null)
      .order("starts_at", { ascending: true }),
    adminClient
      .from("course_enrollments")
      .select("course_id")
      .eq("status", "active"),
  ])

  if (coursesResult.error) throw coursesResult.error
  if (enrollmentsResult.error) throw enrollmentsResult.error

  const enrollmentCounts = new Map<string, number>()
  for (const enrollment of enrollmentsResult.data ?? []) {
    const courseId = String(enrollment.course_id)
    enrollmentCounts.set(courseId, (enrollmentCounts.get(courseId) ?? 0) + 1)
  }

  return ((coursesResult.data ?? []) as PortalCourse[]).map((course) => ({
    ...course,
    enrolled_count: enrollmentCounts.get(course.id) ?? 0,
  }))
}

async function loadAdminEnrollments() {
  const { data, error } = await adminClient
    .from("course_enrollments")
    .select(`
      id,
      course_id,
      course_title,
      course_mode,
      course_date,
      created_at,
      portal_users!course_enrollments_user_id_fkey!inner (
        nome_completo,
        numero,
        matricula
      )
    `)
    .eq("status", "active")
    .order("course_title", { ascending: true })
    .order("created_at", { ascending: true })

  if (error) throw error

  const grouped = new Map<string, {
    course_id: string
    course_title: string
    course_mode: string
    course_date: string
    inscritos: Array<{ enrollment_id: string, nome_completo: string, numero: string, matricula: string }>
  }>()

  for (const item of data ?? []) {
    const user = Array.isArray(item.portal_users) ? item.portal_users[0] : item.portal_users
    if (!user) continue

    const groupKey = `${item.course_id}::${item.course_date}`
    if (!grouped.has(groupKey)) {
      grouped.set(groupKey, {
        course_id: item.course_id,
        course_title: item.course_title,
        course_mode: item.course_mode,
        course_date: item.course_date,
        inscritos: [],
      })
    }

    grouped.get(groupKey)?.inscritos.push({
      enrollment_id: item.id,
      nome_completo: user.nome_completo,
      numero: user.numero,
      matricula: user.matricula,
    })
  }

  return [...grouped.values()]
}

async function loadAdminCourses() {
  const [courses, groupedEnrollments] = await Promise.all([
    loadCourses(),
    loadAdminEnrollments(),
  ])

  const groupedMap = new Map<string, typeof groupedEnrollments[number]["inscritos"]>()
  for (const group of groupedEnrollments) {
    groupedMap.set(group.course_id, [...(groupedMap.get(group.course_id) ?? []), ...group.inscritos])
  }
  if (!courses.length) return []

  const [{ data: sessionRows, error: sessionsError }, { data: meetingRows, error: meetingError }] = await Promise.all([
    adminClient.from("portal_course_sessions")
      .select("id,course_id,starts_at,ends_at,location,sort_order")
      .in("course_id", courses.map((course) => course.id))
      .order("sort_order").order("starts_at"),
    adminClient.from("portal_courses")
      .select("id,meeting_url")
      .in("id", courses.map((course) => course.id)),
  ])
  if (sessionsError) throw sessionsError
  if (meetingError) throw meetingError
  const sessionsByCourse = new Map<string, NonNullable<PortalCourse["sessions"]>>()
  for (const row of sessionRows || []) sessionsByCourse.set(row.course_id, [...(sessionsByCourse.get(row.course_id) || []), row])
  const meetingByCourse = new Map<string, string | null>((meetingRows || []).map((r) => [r.id, r.meeting_url ?? null]))

  return courses.map((course) => ({
    ...course,
    meeting_url: meetingByCourse.get(course.id) ?? null,
    inscritos: groupedMap.get(course.id) ?? [],
    sessions: sessionsByCourse.get(course.id) ?? [],
  }))
}

async function removeEnrollmentAsAdmin(enrollmentId: string, actorUserId: string, reason: string, requestId: string) {
  const { error } = await adminClient.rpc("portal_admin_remove_enrollment", {
    p_enrollment_id: enrollmentId,
    p_actor_user_id: actorUserId,
    p_reason: reason,
    p_request_id: requestId,
  })
  if (error) throw error
}

async function removeCourseAsAdmin(courseId: string, actorUserId: string, requestId: string) {
  const { data, error } = await adminClient.rpc("portal_admin_archive_course", {
    p_course_id: courseId, p_actor_user_id: actorUserId, p_request_id: requestId,
  })
  if (error) throw error
  if (!data) throw new Error("Curso não encontrado.")

  const { error: cancelError } = await adminClient
    .from("course_enrollments")
    .update({
      status: "cancelled_by_admin",
      cancelled_at: new Date().toISOString(),
      cancellation_reason: "Curso excluído pela administração.",
    })
    .eq("course_id", courseId)
    .eq("status", "active")

  if (cancelError) throw cancelError
}

async function createCourseAsAdmin(payload: {
  title: string
  description: string
  instructorName: string
  startsAt: string
  modality: string
  capacityLimit: number
  location: string | null
  createdBy: string
}) {
  const { data, error } = await adminClient
    .from("portal_courses")
    .insert({
      title: payload.title,
      description: payload.description,
      instructor_name: payload.instructorName,
      starts_at: payload.startsAt,
      modality: payload.modality,
      capacity_limit: payload.capacityLimit,
      location: payload.location,
      status: "aberto",
      created_by: payload.createdBy,
    })
    .select("id, title, description, instructor_name, starts_at, modality, location, status, capacity_limit, created_at, updated_at")
    .single()

  if (error) throw error
  return data as PortalCourse
}

async function updateCourseStatusAsAdmin(courseId: string, status: "aberto" | "encerrado") {
  if (status === "aberto") {
    const [courseResult, countResult] = await Promise.all([
      adminClient
        .from("portal_courses")
        .select("id, capacity_limit")
        .eq("id", courseId)
        .single(),
      adminClient
        .from("course_enrollments")
        .select("id", { count: "exact", head: true })
        .eq("course_id", courseId)
        .eq("status", "active"),
    ])
    if (courseResult.error) throw courseResult.error
    if (countResult.error) throw countResult.error

    const capacityLimit = courseResult.data?.capacity_limit
    const activeCount = countResult.count ?? 0
    if (capacityLimit !== null && capacityLimit !== undefined && activeCount >= Number(capacityLimit)) {
      throw new Error("Capacidade máxima de vagas atingida. Aumente o limite de vagas antes de reabrir as inscrições.")
    }
  }

  const { data, error } = await adminClient
    .from("portal_courses")
    .update({ status })
    .eq("id", courseId)
    .select("id, title, description, instructor_name, starts_at, modality, location, status, capacity_limit, created_at, updated_at")
    .single()

  if (error) throw error
  return data as PortalCourse
}

async function updateCourseCapacityAsAdmin(courseId: string, capacityLimit: number) {
  const { data: existingCourse, error: existingCourseError } = await adminClient
    .from("portal_courses")
    .select("id, status")
    .eq("id", courseId)
    .single()

  if (existingCourseError) throw existingCourseError

  const { count: enrollmentCount, error: enrollmentCountError } = await adminClient
    .from("course_enrollments")
    .select("id", { count: "exact", head: true })
    .eq("course_id", courseId)

  if (enrollmentCountError) throw enrollmentCountError

  const nextStatus = (enrollmentCount ?? 0) >= capacityLimit
    ? "encerrado"
    : String(existingCourse.status) === "encerrado"
      ? "encerrado"
      : "aberto"

  const { data, error } = await adminClient
    .from("portal_courses")
    .update({
      capacity_limit: capacityLimit,
      status: nextStatus,
    })
    .eq("id", courseId)
    .select("id, title, description, instructor_name, starts_at, modality, location, status, capacity_limit, created_at, updated_at")
    .single()

  if (error) throw error
  return data as PortalCourse
}

async function fetchUserByMatricula(matricula: string) {
  const { data, error } = await adminClient
    .from("portal_users")
    .select("id, nome_completo, email, numero, matricula, metodo_login, account_status, created_at, updated_at, password_hash")
    .eq("matricula", matricula)
    .maybeSingle()

  if (error) throw error
  return data as PortalUserRow | null
}

async function touchLastLogin(userId: string) {
  const { error } = await adminClient
    .from("portal_users")
    .update({
      ultimo_login_em: new Date().toISOString(),
    })
    .eq("id", userId)

  if (error) throw error
}

Deno.serve(async (req) => {
  const corsResponse = handleCors(req)
  if (corsResponse) return corsResponse

  const responseCors = buildCorsHeaders(req)
  const requestId = crypto.randomUUID()

  try {
    if (req.method !== "POST") {
      return jsonResponse({ error: "Metodo nao permitido." }, { status: 405, headers: responseCors })
    }

    const body = await req.json()
    const action = normalizeText(body.action) || "login"

    if (action === "session") {
      const { session, accountBlocked } = await resolveSession(req, adminClient, { sha256: sha256Hex })
      if (accountBlocked) {
        return jsonResponse({ authenticated: false, error: "Conta suspensa ou desativada." }, { status: 403, headers: responseCors })
      }
      if (!session) {
        return jsonResponse({ authenticated: false }, { status: 401, headers: responseCors })
      }

      const [enrollments, waitlist] = await Promise.all([
        loadEnrollments(session.user.id),
        loadWaitlist(session.user.id),
      ])
      return jsonResponse({
        authenticated: true,
        profile: enrichProfile({
          ...(session.user as PortalUser),
          metodo_login: getLoginMethodLabel(session.user.metodo_login),
        }, session.isAdmin, session.roles),
        enrollments,
        waitlist,
        roles: session.roles,
        isAdmin: session.isAdmin,
        expiresAt: session.expiresAt,
      }, { headers: responseCors })
    }

    if (action === "user_cancel_enrollment") {
      const { session, errorResponse } = await requireSession(req, adminClient, responseCors, { sha256: sha256Hex })
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })

      const courseId = normalizeText(body.courseId)
      if (!courseId) {
        return jsonResponse({ error: "Curso inválido." }, { status: 400, headers: responseCors })
      }

      const { data, error } = await adminClient.rpc("portal_user_cancel_enrollment", {
        p_user_id: session.user.id,
        p_course_id: courseId,
        p_request_id: requestId,
      })
      if (error) {
        const msg = String(error.message || "")
        if (error.code === "P0001" && msg) {
          return jsonResponse({ error: msg }, { status: 409, headers: responseCors })
        }
        throw error
      }

      const row = Array.isArray(data) ? data[0] : data
      const promotedCount = Number(row?.promoted_count ?? 0)
      if (promotedCount > 0) {
        wakeNotificationOutbox(requestId)
      }

      const [enrollments, waitlist] = await Promise.all([
        loadEnrollments(session.user.id),
        loadWaitlist(session.user.id),
      ])

      return jsonResponse({
        success: true,
        promotedCount,
        enrollments,
        waitlist,
      }, { headers: responseCors })
    }

    if (action === "join_waitlist") {
      const { session, errorResponse } = await requireSession(req, adminClient, responseCors, { sha256: sha256Hex })
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })

      const courseId = normalizeText(body.courseId)
      if (!courseId) {
        return jsonResponse({ error: "Curso inválido." }, { status: 400, headers: responseCors })
      }

      const { data, error } = await adminClient.rpc("portal_join_course_waitlist", {
        p_user_id: session.user.id,
        p_course_id: courseId,
      })
      if (error) {
        const msg = String(error.message || "")
        if (error.code === "P0001" && msg) {
          return jsonResponse({ error: msg }, { status: 409, headers: responseCors })
        }
        throw error
      }

      const row = Array.isArray(data) ? data[0] : data
      const waitlist = await loadWaitlist(session.user.id)
      return jsonResponse({
        success: true,
        waitlistId: row?.waitlist_id ?? null,
        position: Number(row?.queue_position ?? 1),
        waitlist,
      }, { headers: responseCors })
    }

    if (action === "leave_waitlist") {
      const { session, errorResponse } = await requireSession(req, adminClient, responseCors, { sha256: sha256Hex })
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })

      const courseId = normalizeText(body.courseId)
      if (!courseId) {
        return jsonResponse({ error: "Curso inválido." }, { status: 400, headers: responseCors })
      }

      const { error } = await adminClient.rpc("portal_leave_course_waitlist", {
        p_user_id: session.user.id,
        p_course_id: courseId,
      })
      if (error) throw error

      const waitlist = await loadWaitlist(session.user.id)
      return jsonResponse({ success: true, waitlist }, { headers: responseCors })
    }

    if (action === "logout") {
      const { session } = await resolveSession(req, adminClient, { sha256: sha256Hex })
      if (session?.sessionId) {
        await adminClient.from("portal_sessions").delete().eq("id", session.sessionId)
      }

      return jsonResponse({ success: true }, { headers: responseCors })
    }

    if (action === "admin_enrollments") {
      const { errorResponse } = await requireAdminWithAudit(req, action, requestId, responseCors)
      if (errorResponse) return errorResponse

      const courses = await loadAdminEnrollments()
      return jsonResponse({
        isAdmin: true,
        courses,
      }, { headers: responseCors })
    }

    if (action === "list_courses") {
      const courses = await loadCourses()
      return jsonResponse({ courses }, { headers: responseCors })
    }

    if (action === "list_ementas") {
      const { data, error } = await adminClient
        .from("portal_ementas")
        .select("id, nome, ementa, objetivo_geral, objetivos_especificos_intro, objetivos_especificos_itens, created_at")
        .order("nome", { ascending: true })
      if (error) throw error
      return jsonResponse({ ementas: data ?? [] }, { headers: responseCors })
    }

    if (action === "request_magic_link") {
      const email = normalizeEmail(body.email)
      const ipLimited = await enforceRateLimit(extractClientIp(req), {
        scope: "magic_link_ip", windowSeconds: 300, maxAttempts: 12, blockSeconds: 300,
      }, responseCors)
      if (ipLimited) return ipLimited
      const limited = await enforceRateLimit(email || extractClientIp(req), {
        scope: "magic_link", windowSeconds: 300, maxAttempts: 5, blockSeconds: 600,
      }, responseCors)
      if (limited) return limited
      try {
        if (EMAIL_PATTERN.test(email)) {
          const user = await fetchPortalUserByEmail(email)
          if (user && isAccountActive(user)) {
            const token = crypto.randomUUID() + crypto.randomUUID().replaceAll("-", "")
            await adminClient.from("portal_password_reset_tokens").delete().eq("user_id", user.id).eq("purpose", "login").is("used_at", null)
            const { error } = await adminClient.from("portal_password_reset_tokens").insert({
              user_id: user.id, token_hash: await sha256Hex(token), purpose: "login",
              expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
            })
            if (error) throw error
            const siteUrl = getPortalSiteUrl(req)
            const loginUrl = new URL("login.html", siteUrl.endsWith("/") ? siteUrl : `${siteUrl}/`).toString()
            const link = `${loginUrl}?magic_token=${encodeURIComponent(token)}`
            EdgeRuntime.waitUntil(sendTransactionalEmail({
              to: [{ email: user.email, name: user.nome_completo }],
              subject: "Seu link de acesso APPE",
              html: `<p>Olá, ${escapeHtml(user.nome_completo)}.</p><p><a href="${escapeHtml(link)}">Entrar no portal APPE</a>. O link expira em 10 minutos.</p>`,
              text: `Acesse o portal APPE em até 10 minutos: ${link}`,
              tags: ["magic-login"],
            }).then((result) => {
              if (!result.delivered) console.error("Falha ao enviar magic link", { requestId })
            }).catch(() => console.error("Falha ao enviar magic link", { requestId })))
          }
        }
      } catch { console.error("Falha ao preparar magic link", { requestId }) }
      return jsonResponse({ success: true }, { headers: responseCors })
    }

    if (action === "consume_magic_link") {
      const token = normalizeText(body.token)
      if (!token) return jsonResponse({ error: "Link inválido ou expirado." }, { status: 401, headers: responseCors })
      const { data: userId, error } = await adminClient.rpc("portal_consume_magic_link", { p_token_hash: await sha256Hex(token) })
      if (error || !userId) return jsonResponse({ error: "Link inválido ou expirado." }, { status: 401, headers: responseCors })
      const { data: user, error: userError } = await adminClient.from("portal_users")
        .select("id,nome_completo,email,numero,matricula,metodo_login,account_status,created_at,updated_at")
        .eq("id", userId).maybeSingle()
      if (userError || !user || !isAccountActive(user)) return jsonResponse({ error: "Conta indisponível." }, { status: 401, headers: responseCors })
      const [session, roleInfo] = await Promise.all([createSession(user.id), loadUserRoles(adminClient, user.id, user.email)])
      const profile = enrichProfile(user as PortalUser, roleInfo.isAdmin, roleInfo.roles)
      return jsonResponse({ token: session.token, expiresAt: session.expiresAt, profile, isAdmin: roleInfo.isAdmin }, { headers: responseCors })
    }

    if (action === "auth_google_callback") {
      const accessToken = normalizeText(body.accessToken)
      if (!accessToken) return jsonResponse({ error: "Credencial Google inválida." }, { status: 401, headers: responseCors })
      const { data, error } = await adminClient.auth.getUser(accessToken)
      if (error || !data.user?.email) return jsonResponse({ error: "Credencial Google inválida." }, { status: 401, headers: responseCors })
      const googleIdentity = (data.user.identities || []).find((identity) => identity.provider === "google")
      const identityData = googleIdentity?.identity_data as Record<string, unknown> | undefined
      const verifiedEmail = identityData?.email_verified === true
        && normalizeEmail(String(identityData?.email || "")) === normalizeEmail(data.user.email)
      if (!verifiedEmail) return jsonResponse({ error: "O Google não confirmou este e-mail." }, { status: 403, headers: responseCors })
      const { data: user, error: userError } = await adminClient.from("portal_users")
        .select("id,nome_completo,email,numero,matricula,metodo_login,account_status,created_at,updated_at")
        .eq("email", normalizeEmail(data.user.email)).maybeSingle()
      if (userError) throw userError
      if (!user || !isAccountActive(user)) return jsonResponse({ error: "Não há conta APPE ativa vinculada a este e-mail." }, { status: 403, headers: responseCors })
      const { error: updateError } = await adminClient.from("portal_users").update({ metodo_login: "gmail" }).eq("id", user.id)
      if (updateError) throw updateError
      const [session, roleInfo] = await Promise.all([createSession(user.id), loadUserRoles(adminClient, user.id, user.email)])
      const profile = enrichProfile({ ...(user as PortalUser), metodo_login: "gmail" }, roleInfo.isAdmin, roleInfo.roles)
      return jsonResponse({ token: session.token, expiresAt: session.expiresAt, profile, isAdmin: roleInfo.isAdmin }, { headers: responseCors })
    }

    if (action === "prepare_password_recovery") {
      const email = normalizeEmail(body.email)
      if (!EMAIL_PATTERN.test(email)) {
        return jsonResponse({ error: "Informe um email valido." }, { status: 400, headers: responseCors })
      }

      const ipLimited = await enforceRateLimit(
        extractClientIp(req),
        { scope: "recovery_ip", windowSeconds: 300, maxAttempts: 10, blockSeconds: 300 },
        responseCors,
      )
      if (ipLimited) return ipLimited

      const emailLimited = await enforceRateLimit(
        email,
        { scope: "recovery_email", windowSeconds: 300, maxAttempts: 5, blockSeconds: 600 },
        responseCors,
      )
      if (emailLimited) return emailLimited

      try {
        const user = await fetchPortalUserByEmail(email)
        if (user && isAccountActive(user)) {
          EdgeRuntime.waitUntil(sendPasswordRecoveryEmail(user, req).catch(() => {
            console.error("Falha no envio de recuperacao de senha:", { requestId })
          }))
        }

        return jsonResponse({ success: true }, { headers: responseCors })
      } catch {
        console.error("Erro ao preparar recuperacao de senha:", { requestId })
        return jsonResponse({ success: true }, { headers: responseCors })
      }
    }

    if (action === "verify_password_reset_token") {
      const ipLimited = await enforceRateLimit(
        extractClientIp(req),
        { scope: "recovery_verify_ip", windowSeconds: 300, maxAttempts: 20, blockSeconds: 300 },
        responseCors,
      )
      if (ipLimited) return ipLimited

      const token = normalizeText(body.token)
      if (!token) {
        return jsonResponse({ error: "Token de recuperacao ausente." }, { status: 400, headers: responseCors })
      }

      const resetToken = await verifyPasswordResetToken(token)
      if (!resetToken) {
        return jsonResponse({ error: "O link de recuperacao expirou ou nao e mais valido. Solicite um novo email." }, { status: 401, headers: responseCors })
      }

      return jsonResponse({ success: true }, { headers: responseCors })
    }

    if (action === "reset_password_with_token") {
      const token = normalizeText(body.token)
      const password = typeof body.password === "string" ? body.password : ""
      if (!token) {
        return jsonResponse({ error: "Token de recuperacao ausente." }, { status: 400, headers: responseCors })
      }

      if (!validateNewPassword(password)) {
        return jsonResponse({ error: newPasswordValidationMessage() }, { status: 400, headers: responseCors })
      }

      const result = await resetPasswordWithToken(token, password)
      if (!result.ok) {
        return jsonResponse({ error: result.message }, { status: result.status, headers: responseCors })
      }

      return jsonResponse({ success: true }, { headers: responseCors })
    }

    if (action === "sync_recovery_password") {
      const authUser = await getSupabaseUserFromRequest(req)
      if (!authUser?.email || !authUser.id) {
        return jsonResponse({ error: "Sessao de recuperacao invalida." }, { status: 401, headers: responseCors })
      }

      const password = typeof body.password === "string" ? body.password : ""
      if (!validateNewPassword(password)) {
        return jsonResponse({ error: newPasswordValidationMessage() }, { status: 400, headers: responseCors })
      }

      const portalUser = await fetchPortalUserByEmail(normalizeEmail(authUser.email))
      if (!portalUser) {
        return jsonResponse({ error: "Nenhuma conta do portal foi encontrada para este email." }, { status: 404, headers: responseCors })
      }

      if (!isAccountActive(portalUser)) {
        return jsonResponse({ error: "Conta suspensa ou desativada." }, { status: 403, headers: responseCors })
      }

      const passwordHash = await hashPassword(password)
      const { error: updateError } = await adminClient
        .from("portal_users")
        .update({
          password_hash: passwordHash,
          metodo_login: "senha",
          ultimo_login_em: new Date().toISOString(),
        })
        .eq("id", portalUser.id)

      if (updateError) throw updateError

      const { error: tokensError } = await adminClient
        .from("portal_password_reset_tokens")
        .update({ used_at: new Date().toISOString() })
        .eq("user_id", portalUser.id)
        .is("used_at", null)
      if (tokensError) throw tokensError

      const { error: sessionsError } = await adminClient
        .from("portal_sessions")
        .delete()
        .eq("user_id", portalUser.id)
      if (sessionsError) throw sessionsError

      return jsonResponse({ success: true }, { headers: responseCors })
    }

    if (action === "admin_list_courses") {
      const { errorResponse } = await requireAdminWithAudit(req, action, requestId, responseCors)
      if (errorResponse) return errorResponse

      const [courses, pendingRes, failedRes] = await Promise.all([
        loadAdminCourses(),
        adminClient
          .from("portal_notification_outbox")
          .select("id", { count: "exact", head: true })
          .in("status", ["pending", "retry"]),
        adminClient
          .from("portal_notification_outbox")
          .select("id", { count: "exact", head: true })
          .eq("status", "failed"),
      ])
      return jsonResponse({
        courses,
        outboxSummary: {
          pending: pendingRes.count ?? 0,
          failed: failedRes.count ?? 0,
        },
      }, { headers: responseCors })
    }

    if (action === "admin_create_ementa") {
      const { session, errorResponse } = await requireAdminWithAudit(req, action, requestId, responseCors)
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })

      const nome = normalizeText(body.nome).replace(/\.+$/, "").trim()
      const ementa = normalizeText(body.ementa)
      const objetivoGeral = normalizeText(body.objetivoGeral)
      const objetivosEspecificosIntro = normalizeText(body.objetivosEspecificosIntro) || "Ao final do curso, o aluno será capaz de:"
      const rawItens = Array.isArray(body.objetivosEspecificosItens) ? body.objetivosEspecificosItens : []
      const objetivosEspecificosItens = rawItens
        .map((item: unknown) => normalizeText(item).replace(/^[•●▪\-*]\s*/, "").trim())
        .filter((item: string) => item.length > 0)

      if (nome.length < 3 || ementa.length < 10 || objetivoGeral.length < 10 || objetivosEspecificosItens.length === 0) {
        return jsonResponse(
          { error: "Preencha nome do curso, ementa, objetivo geral e pelo menos um objetivo específico." },
          { status: 400, headers: responseCors },
        )
      }

      const id = slugifyEmentaId(nome)
      if (!id) {
        return jsonResponse({ error: "Nome do curso inválido para gerar identificador." }, { status: 400, headers: responseCors })
      }

      const { data: existing, error: existingError } = await adminClient
        .from("portal_ementas")
        .select("id")
        .eq("id", id)
        .maybeSingle()
      if (existingError) throw existingError
      if (existing) {
        return jsonResponse({ error: "Já existe uma ementa cadastrada com este nome." }, { status: 409, headers: responseCors })
      }

      const { data: created, error: insertError } = await adminClient
        .from("portal_ementas")
        .insert({
          id,
          nome,
          ementa,
          objetivo_geral: objetivoGeral,
          objetivos_especificos_intro: objetivosEspecificosIntro,
          objetivos_especificos_itens: objetivosEspecificosItens,
          created_by: session.user.id,
        })
        .select("id, nome, ementa, objetivo_geral, objetivos_especificos_intro, objetivos_especificos_itens, created_at")
        .single()
      if (insertError) throw insertError

      await recordAuditLog(adminClient, {
        actorUserId: session.user.id,
        actorRole: "admin",
        action: "ementa_created",
        entityType: "portal_ementa",
        entityId: created.id,
        requestId,
        afterData: { id: created.id, nome: created.nome },
        outcome: "success",
      })

      return jsonResponse({ success: true, ementa: created }, { headers: responseCors })
    }

    if (action === "admin_update_ementa") {
      const { session, errorResponse } = await requireAdminWithAudit(req, action, requestId, responseCors)
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })

      const id = normalizeText(body.id)
      const nome = normalizeText(body.nome).replace(/\.+$/, "").trim()
      const ementa = normalizeText(body.ementa)
      const objetivoGeral = normalizeText(body.objetivoGeral)
      const objetivosEspecificosIntro = normalizeText(body.objetivosEspecificosIntro) || "Ao final do curso, o aluno será capaz de:"
      const rawItens = Array.isArray(body.objetivosEspecificosItens) ? body.objetivosEspecificosItens : []
      const objetivosEspecificosItens = rawItens
        .map((item: unknown) => normalizeText(item).replace(/^[•●▪\-*]\s*/, "").trim())
        .filter((item: string) => item.length > 0)

      if (!id || nome.length < 3 || ementa.length < 10 || objetivoGeral.length < 10 || objetivosEspecificosItens.length === 0) {
        return jsonResponse(
          { error: "Preencha nome do curso, ementa, objetivo geral e pelo menos um objetivo específico." },
          { status: 400, headers: responseCors },
        )
      }

      const { data: updated, error: updateError } = await adminClient
        .from("portal_ementas")
        .update({
          nome,
          ementa,
          objetivo_geral: objetivoGeral,
          objetivos_especificos_intro: objetivosEspecificosIntro,
          objetivos_especificos_itens: objetivosEspecificosItens,
        })
        .eq("id", id)
        .select("id, nome, ementa, objetivo_geral, objetivos_especificos_intro, objetivos_especificos_itens, created_at")
        .maybeSingle()
      if (updateError) throw updateError
      if (!updated) {
        return jsonResponse({ error: "Ementa dinâmica não encontrada." }, { status: 404, headers: responseCors })
      }

      await recordAuditLog(adminClient, {
        actorUserId: session.user.id,
        actorRole: "admin",
        action: "ementa_updated",
        entityType: "portal_ementa",
        entityId: updated.id,
        requestId,
        afterData: { id: updated.id, nome: updated.nome },
        outcome: "success",
      })

      return jsonResponse({ success: true, ementa: updated }, { headers: responseCors })
    }

    if (action === "admin_delete_ementa") {
      const { session, errorResponse } = await requireAdminWithAudit(req, action, requestId, responseCors)
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })

      const id = normalizeText(body.id)
      if (!id) {
        return jsonResponse({ error: "Identificador da ementa inválido." }, { status: 400, headers: responseCors })
      }

      const { data: deleted, error: deleteError } = await adminClient
        .from("portal_ementas")
        .delete()
        .eq("id", id)
        .select("id, nome")
        .maybeSingle()
      if (deleteError) throw deleteError
      if (!deleted) {
        return jsonResponse({ error: "Ementa dinâmica não encontrada." }, { status: 404, headers: responseCors })
      }

      await recordAuditLog(adminClient, {
        actorUserId: session.user.id,
        actorRole: "admin",
        action: "ementa_deleted",
        entityType: "portal_ementa",
        entityId: deleted.id,
        requestId,
        beforeData: { id: deleted.id, nome: deleted.nome },
        outcome: "success",
      })

      return jsonResponse({ success: true }, { headers: responseCors })
    }

    if (action === "admin_list_admins") {
      const { session, errorResponse } = await requireAdminWithAudit(req, action, requestId, responseCors)
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })

      const { data: roleRows, error: rolesError } = await adminClient
        .from("portal_user_roles")
        .select("user_id, granted_at, reason")
        .eq("role_key", "admin")
        .is("revoked_at", null)
        .order("granted_at", { ascending: true })
      if (rolesError) throw rolesError

      const userIds = [...new Set((roleRows ?? []).map((r) => r.user_id).filter(Boolean))]
      if (!userIds.length) {
        return jsonResponse({ admins: [], currentUserId: session.user.id }, { headers: responseCors })
      }

      const { data: usersData, error: usersError } = await adminClient
        .from("portal_users")
        .select("id, nome_completo, email, matricula, account_status")
        .in("id", userIds)
      if (usersError) throw usersError

      const userMap = new Map((usersData ?? []).map((u) => [u.id, u]))
      const admins = (roleRows ?? [])
        .map((role) => {
          const user = userMap.get(role.user_id)
          if (!user || !isAccountActive(user)) return null
          return {
            id: user.id,
            nome_completo: user.nome_completo,
            email: user.email,
            matricula: user.matricula,
            granted_at: role.granted_at,
          }
        })
        .filter(Boolean)

      return jsonResponse({ admins, currentUserId: session.user.id }, { headers: responseCors })
    }

    if (action === "admin_lookup_user_by_matricula") {
      const { session, errorResponse } = await requireAdminWithAudit(req, action, requestId, responseCors)
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })

      const matricula = normalizeText(body.matricula)
      if (!MATRICULA_PATTERN.test(matricula)) {
        return jsonResponse({ error: "Use o formato 123456789/01 para a matrícula." }, { status: 400, headers: responseCors })
      }

      const { data: user, error: userError } = await adminClient
        .from("portal_users")
        .select("id, nome_completo, email, matricula, account_status")
        .eq("matricula", matricula)
        .maybeSingle()
      if (userError) throw userError
      if (!user) {
        return jsonResponse({ error: "Nenhum usuário encontrado com esta matrícula." }, { status: 404, headers: responseCors })
      }

      const { data: activeAdminRole, error: roleError } = await adminClient
        .from("portal_user_roles")
        .select("id")
        .eq("user_id", user.id)
        .eq("role_key", "admin")
        .is("revoked_at", null)
        .maybeSingle()
      if (roleError) throw roleError

      return jsonResponse({
        user: {
          id: user.id,
          nome_completo: user.nome_completo,
          email: user.email,
          matricula: user.matricula,
          account_status: user.account_status,
          isAdmin: Boolean(activeAdminRole),
        },
      }, { headers: responseCors })
    }

    if (action === "admin_grant_admin_role") {
      const { session, errorResponse } = await requireAdminWithAudit(req, action, requestId, responseCors)
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })

      const userId = normalizeText(body.userId)
      const matricula = normalizeText(body.matricula)
      if (!userId && !MATRICULA_PATTERN.test(matricula)) {
        return jsonResponse({ error: "Informe um usuário ou matrícula válida." }, { status: 400, headers: responseCors })
      }

      const userQuery = adminClient
        .from("portal_users")
        .select("id, nome_completo, email, matricula, account_status")
      const { data: targetUser, error: userError } = userId
        ? await userQuery.eq("id", userId).maybeSingle()
        : await userQuery.eq("matricula", matricula).maybeSingle()
      if (userError) throw userError
      if (!targetUser) {
        return jsonResponse({ error: "Usuário não encontrado." }, { status: 404, headers: responseCors })
      }
      if (!isAccountActive(targetUser)) {
        return jsonResponse({ error: "Não é possível conceder acesso admin para conta suspensa ou anonimizada." }, { status: 400, headers: responseCors })
      }

      const { data: existingRole, error: existingError } = await adminClient
        .from("portal_user_roles")
        .select("id")
        .eq("user_id", targetUser.id)
        .eq("role_key", "admin")
        .is("revoked_at", null)
        .maybeSingle()
      if (existingError) throw existingError

      if (!existingRole) {
        const { error: insertError } = await adminClient
          .from("portal_user_roles")
          .insert({
            user_id: targetUser.id,
            role_key: "admin",
            granted_by: session.user.id,
            reason: "Concedido pelo painel administrativo.",
          })
        if (insertError && !isUniqueViolation(insertError, "portal_user_roles_active_unique")) {
          throw insertError
        }

        await recordAuditLog(adminClient, {
          actorUserId: session.user.id,
          actorRole: "admin",
          action: "admin_role_granted",
          entityType: "portal_user",
          entityId: targetUser.id,
          requestId,
          afterData: { role_key: "admin", matricula: targetUser.matricula },
          outcome: "success",
        })
      }

      return jsonResponse({
        success: true,
        user: {
          id: targetUser.id,
          nome_completo: targetUser.nome_completo,
          matricula: targetUser.matricula,
          isAdmin: true,
        },
      }, { headers: responseCors })
    }

    if (action === "admin_revoke_admin_role") {
      const { session, errorResponse } = await requireAdminWithAudit(req, action, requestId, responseCors)
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })

      const targetUserId = normalizeText(body.userId)
      if (!targetUserId) {
        return jsonResponse({ error: "Usuário inválido." }, { status: 400, headers: responseCors })
      }

      if (targetUserId === session.user.id) {
        return jsonResponse({ error: "Você não pode remover seu próprio acesso de administrador." }, { status: 400, headers: responseCors })
      }

      const { count: activeAdminCount, error: countError } = await adminClient
        .from("portal_user_roles")
        .select("id", { count: "exact", head: true })
        .eq("role_key", "admin")
        .is("revoked_at", null)
      if (countError) throw countError
      if ((activeAdminCount ?? 0) <= 1) {
        return jsonResponse({ error: "Não é possível remover o último administrador ativo." }, { status: 400, headers: responseCors })
      }

      const { data: revokedRows, error: revokeError } = await adminClient
        .from("portal_user_roles")
        .update({ revoked_at: new Date().toISOString() })
        .eq("user_id", targetUserId)
        .eq("role_key", "admin")
        .is("revoked_at", null)
        .select("id")
      if (revokeError) throw revokeError
      if (!revokedRows?.length) {
        return jsonResponse({ error: "Este usuário não possui papel de administrador ativo." }, { status: 404, headers: responseCors })
      }

      await recordAuditLog(adminClient, {
        actorUserId: session.user.id,
        actorRole: "admin",
        action: "admin_role_revoked",
        entityType: "portal_user",
        entityId: targetUserId,
        requestId,
        beforeData: { role_key: "admin" },
        afterData: { revoked: true },
        outcome: "success",
      })

      return jsonResponse({ success: true }, { headers: responseCors })
    }

    if (action === "admin_search_users") {
      const { session, errorResponse } = await requireAdminWithAudit(req, action, requestId, responseCors)
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })

      const query = normalizeText(body.query)
      const offset = Number.isInteger(body.offset) ? Math.max(0, Number(body.offset)) : 0
      const limit = Math.min(Number.isInteger(body.limit) ? Number(body.limit) : 25, 50)
      if (query.length < 2 || query.length > 100 || limit < 1) {
        return jsonResponse({ error: "Informe uma busca entre 2 e 100 caracteres." }, { status: 400, headers: responseCors })
      }
      const { data, error } = await adminClient.rpc("portal_admin_search_users", {
        p_query: query, p_offset: offset, p_limit: limit,
      })
      if (error) throw error
      const rows = (data || []) as Array<{ total_count: number; [key: string]: unknown }>
      await recordAuditLog(adminClient, {
        actorUserId: session.user.id, actorRole: "admin", action: "portal_users_searched",
        entityType: "portal_user", requestId, outcome: "success",
        afterData: { resultCount: rows.length },
      })
      return jsonResponse({
        users: rows.map((row) => {
          const { total_count: _total, ...user } = row
          return user
        }),
        totalCount: Number(rows[0]?.total_count || 0),
      }, { headers: responseCors })
    }

    if (action === "admin_anonymize_user") {
      const { session, errorResponse } = await requireAdminWithAudit(req, action, requestId, responseCors)
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })

      const targetUserId = normalizeText(body.targetUserId)
      const reasonCode = normalizeText(body.reasonCode)
      const verificationRef = normalizeText(body.verificationRef)
      const identityVerified = body.identityVerified === true
      if (!targetUserId || !identityVerified || !/^[A-Za-z0-9._/-]{3,80}$/.test(verificationRef)) {
        return jsonResponse({ error: "Validação externa, conta e protocolo institucional são obrigatórios." }, { status: 400, headers: responseCors })
      }
      const { data, error } = await adminClient.rpc("portal_anonymize_user", {
        p_actor_user_id: session.user.id, p_target_user_id: targetUserId,
        p_reason_code: reasonCode, p_verification_ref: verificationRef,
        p_identity_verified: identityVerified, p_request_id: requestId,
      })
      if (error) throw error
      if (data !== true) return jsonResponse({ error: "Conta não encontrada ou já anonimizada." }, { status: 404, headers: responseCors })
      return jsonResponse({ success: true }, { headers: responseCors })
    }

    if (action === "admin_update_course") {
      const { session, errorResponse } = await requireAdminWithAudit(req, action, requestId, responseCors)
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })
      const courseId = normalizeText(body.courseId)
      const workload = Number(body.workloadHours)
      const sessions = Array.isArray(body.sessions) ? body.sessions : []
      const notifyEnrolled = body.notifyEnrolled === true
      const modality = normalizeText(body.modality) || null
      const location = body.location !== undefined ? (normalizeText(body.location) || null) : null
      const meetingParsed = body.meetingUrl !== undefined ? parseMeetingUrl(body.meetingUrl) : null
      if (meetingParsed?.invalid) {
        return jsonResponse({ error: "Link da aula inválido. Use uma URL iniciando com https://." }, { status: 400, headers: responseCors })
      }
      if (modality && !["online", "presencial", "ambos"].includes(modality)) {
        return jsonResponse({ error: "Modalidade invalida." }, { status: 400, headers: responseCors })
      }
      if (!courseId || !Number.isInteger(workload) || workload <= 0 || !sessions.length
        || sessions.some((item: Record<string, unknown>) => !item || !Number.isFinite(Date.parse(String(item.startsAt)))
          || !Number.isFinite(Date.parse(String(item.endsAt)))
          || Date.parse(String(item.endsAt)) <= Date.parse(String(item.startsAt)))) {
        return jsonResponse({ error: "Dados do curso ou encontros inválidos." }, { status: 400, headers: responseCors })
      }
      const { data, error } = await adminClient.rpc("portal_admin_update_course", {
        p_course_id: courseId, p_title: normalizeText(body.title),
        p_summary: normalizeText(body.summary), p_objective: normalizeText(body.objectiveGeneral),
        p_program: normalizeText(body.programContent), p_instructors: normalizeText(body.instructors),
        p_workload: workload, p_sessions: sessions, p_notify_enrolled: notifyEnrolled,
        p_actor: session.user.id, p_request_id: requestId,
        p_modality: modality, p_location: location,
      })
      if (error) throw error
      if (!data) return jsonResponse({ error: "Curso não encontrado." }, { status: 404, headers: responseCors })
      if (meetingParsed !== null) {
        const { error: meetingErr } = await adminClient
          .from("portal_courses")
          .update({ meeting_url: meetingParsed.url })
          .eq("id", courseId)
        if (meetingErr) throw meetingErr
      }
      if (notifyEnrolled) wakeNotificationOutbox(requestId)
      return jsonResponse({ success: true, notificationsQueued: notifyEnrolled }, { headers: responseCors })
    }

    if (action === "admin_add_enrollment") {
      const { session, errorResponse } = await requireAdminWithAudit(req, action, requestId, responseCors)
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })
      const courseId = normalizeText(body.courseId)
      let userId = normalizeText(body.userId)
      const matricula = normalizeText(body.matricula)
      if (!courseId || (!userId && !MATRICULA_PATTERN.test(matricula))) return jsonResponse({ error: "Curso e matrícula válida são obrigatórios." }, { status: 400, headers: responseCors })
      if (!userId) {
        const { data: student, error: studentError } = await adminClient.from("portal_users")
          .select("id").eq("matricula", matricula).eq("account_status", "active").maybeSingle()
        if (studentError) throw studentError
        if (!student) return jsonResponse({ error: "Servidor ativo não encontrado." }, { status: 404, headers: responseCors })
        userId = student.id
      }
      const { data: enrollmentId, error } = await adminClient.rpc("portal_admin_add_enrollment", {
        p_course_id: courseId, p_user_id: userId, p_actor_user_id: session.user.id, p_request_id: requestId,
      })
      if (error) {
        const msg = String(error.message || "")
        if (error.code === "P0001" && msg) {
          const friendly = msg.includes("Vagas encerradas")
            ? "Vagas encerradas para este curso. Reabra as vagas ou aumente o limite antes de inscrever o servidor."
            : msg
          return jsonResponse({ error: friendly }, { status: 409, headers: responseCors })
        }
        throw error
      }
      wakeNotificationOutbox(requestId)
      return jsonResponse({ success: true, enrollmentId }, { headers: responseCors })
    }

    if (action === "admin_remove_enrollment") {
      const { session, errorResponse } = await requireAdminWithAudit(req, action, requestId, responseCors)
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })

      const enrollmentId = normalizeText(body.enrollmentId)
      if (!enrollmentId) {
        return jsonResponse({ error: "Inscricao invalida." }, { status: 400, headers: responseCors })
      }

      const reason = normalizeText(body.reason)
      if (reason.length < 3) return jsonResponse({ error: "Informe o motivo da remoção." }, { status: 400, headers: responseCors })
      await removeEnrollmentAsAdmin(enrollmentId, session.user.id, reason, requestId)
      wakeNotificationOutbox(requestId)

      return jsonResponse({
        success: true,
      }, { headers: responseCors })
    }

    if (action === "admin_delete_course") {
      const { session, errorResponse } = await requireAdminWithAudit(req, action, requestId, responseCors)
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })

      const courseId = normalizeText(body.courseId)
      if (!courseId) {
        return jsonResponse({ error: "Curso invalido." }, { status: 400, headers: responseCors })
      }

      await removeCourseAsAdmin(courseId, session.user.id, requestId)

      return jsonResponse({ success: true }, { headers: responseCors })
    }

    if (action === "admin_create_course") {
      const { session, errorResponse } = await requireAdminWithAudit(req, action, requestId, responseCors)
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })

      const title = normalizeText(body.title)
      const description = normalizeText(body.description)
      const instructorName = normalizeText(body.instructorName)
      const startsAt = normalizeText(body.startsAt)
      const objectiveGeneral = normalizeText(body.objectiveGeneral)
      const programContent = normalizeText(body.programContent)
      const workloadHours = Number(body.workloadHours)
      const sessions = Array.isArray(body.sessions) ? body.sessions : []
      const modality = normalizeText(body.modality)
      const capacityLimit = Number.parseInt(String(body.capacityLimit ?? ""), 10)
      const location = normalizeText(body.location) || null
      const meetingParsed = parseMeetingUrl(body.meetingUrl)
      if (meetingParsed.invalid) {
        return jsonResponse({ error: "Link da aula inválido. Use uma URL iniciando com https://." }, { status: 400, headers: responseCors })
      }

      if (!title || !description || !instructorName || !startsAt || !objectiveGeneral || !programContent || !Number.isInteger(workloadHours) || workloadHours < 1 || !sessions.length) {
        return jsonResponse({ error: "Preencha título, resumo, objetivo, conteúdo, carga horária e encontros." }, { status: 400, headers: responseCors })
      }

      if (!["online", "presencial", "ambos"].includes(modality)) {
        return jsonResponse({ error: "Modalidade invalida." }, { status: 400, headers: responseCors })
      }

      if (Number.isNaN(Date.parse(startsAt))) {
        return jsonResponse({ error: "Horario invalido." }, { status: 400, headers: responseCors })
      }

      if (!Number.isInteger(capacityLimit) || capacityLimit <= 0) {
        return jsonResponse({ error: "Informe um limite de vagas valido." }, { status: 400, headers: responseCors })
      }

      const { data: courseId, error: createError } = await adminClient.rpc("portal_admin_create_course", {
        p_title: title, p_summary: description, p_objective: objectiveGeneral,
        p_program: programContent, p_instructors: instructorName, p_workload: workloadHours,
        p_modality: modality, p_location: location, p_capacity: capacityLimit,
        p_sessions: sessions, p_actor: session.user.id, p_request_id: requestId,
      })
      if (createError) throw createError
      if (meetingParsed.url) {
        const { error: meetingErr } = await adminClient
          .from("portal_courses")
          .update({ meeting_url: meetingParsed.url })
          .eq("id", courseId)
        if (meetingErr) throw meetingErr
      }
      const { data: course, error: fetchError } = await adminClient.from("portal_courses")
        .select("id,title,description,summary,instructor_name,starts_at,modality,location,status,capacity_limit,slug,created_at,updated_at")
        .eq("id", courseId).single()
      if (fetchError) throw fetchError

      return jsonResponse({ success: true, course }, { headers: responseCors })
    }

    if (action === "admin_update_course_status") {
      const { session, errorResponse } = await requireAdminWithAudit(req, action, requestId, responseCors)
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })

      const courseId = normalizeText(body.courseId)
      const status = normalizeText(body.status) as "aberto" | "encerrado"

      if (!courseId || !["aberto", "encerrado"].includes(status)) {
        return jsonResponse({ error: "Dados do curso invalidos." }, { status: 400, headers: responseCors })
      }

      let course: PortalCourse
      try {
        course = await updateCourseStatusAsAdmin(courseId, status)
      } catch (err) {
        const msg = err instanceof Error ? err.message : ""
        if (msg.includes("Capacidade máxima de vagas atingida")) {
          return jsonResponse({ error: msg }, { status: 400, headers: responseCors })
        }
        throw err
      }
      await recordAuditLog(adminClient, {
        actorUserId: session.user.id,
        actorRole: "admin",
        action: "course_status_updated",
        entityType: "portal_course",
        entityId: course.id,
        requestId,
        afterData: { status: course.status },
        outcome: "success",
      })

      return jsonResponse({ success: true, course }, { headers: responseCors })
    }

    if (action === "admin_update_course_capacity") {
      const { session, errorResponse } = await requireAdminWithAudit(req, action, requestId, responseCors)
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })

      const courseId = normalizeText(body.courseId)
      const capacityLimit = Number.parseInt(String(body.capacityLimit ?? ""), 10)

      if (!courseId || !Number.isInteger(capacityLimit) || capacityLimit <= 0) {
        return jsonResponse({ error: "Dados do curso invalidos." }, { status: 400, headers: responseCors })
      }

      const reason = normalizeText(body.reason)
      if (reason.length < 3) return jsonResponse({ error: "Informe o motivo da alteração de capacidade." }, { status: 400, headers: responseCors })
      const { error: capacityError } = await adminClient.rpc("portal_admin_reduce_capacity", {
        p_course_id: courseId, p_new_capacity: capacityLimit, p_actor_user_id: session.user.id, p_reason: reason, p_request_id: requestId,
      })
      if (capacityError) throw capacityError
      await adminClient.rpc("portal_promote_next_waitlist", { p_course_id: courseId })
      wakeNotificationOutbox(requestId)
      const { data: course, error: courseError } = await adminClient.from("portal_courses")
        .select("id,title,description,instructor_name,starts_at,modality,location,status,capacity_limit,created_at,updated_at")
        .eq("id", courseId).single()
      if (courseError) throw courseError
      return jsonResponse({ success: true, course }, { headers: responseCors })
    }

    if (action === "login") {
      const matricula = normalizeText(body.matricula)
      const password = typeof body.password === "string" ? body.password : ""

      if (!matricula || !password) {
        return jsonResponse({ error: "Preencha matricula e senha." }, { status: 400, headers: responseCors })
      }

      if (!MATRICULA_PATTERN.test(matricula)) {
        return jsonResponse({ error: "Use o formato 123456789/01 para a matricula." }, { status: 400, headers: responseCors })
      }

      const ipLimited = await enforceRateLimit(
        extractClientIp(req),
        { scope: "login_ip", windowSeconds: 60, maxAttempts: 20, blockSeconds: 300 },
        responseCors,
      )
      if (ipLimited) return ipLimited

      const matriculaLimited = await enforceRateLimit(
        matricula,
        { scope: "login_matricula", windowSeconds: 300, maxAttempts: 8, blockSeconds: 300 },
        responseCors,
      )
      if (matriculaLimited) return matriculaLimited

      const user = await fetchUserByMatricula(matricula)
      if (!user?.password_hash) {
        return jsonResponse({ error: "Matricula ou senha incorretos." }, { status: 401, headers: responseCors })
      }

      const passwordMatches = await verifyPassword(password, user.password_hash)
      if (!passwordMatches) {
        return jsonResponse({ error: "Matricula ou senha incorretos." }, { status: 401, headers: responseCors })
      }

      if (!isAccountActive(user)) {
        return jsonResponse({ error: "Conta suspensa ou desativada. Procure a administracao." }, { status: 403, headers: responseCors })
      }

      await touchLastLogin(user.id)
      const session = await createSession(user.id)
      const [enrollments, waitlist, roleInfo] = await Promise.all([
        loadEnrollments(user.id),
        loadWaitlist(user.id),
        loadUserRoles(adminClient, user.id, user.email),
      ])

      return jsonResponse({
        authenticated: true,
        token: session.token,
        expiresAt: session.expiresAt,
        profile: enrichProfile({
          ...user,
          metodo_login: getLoginMethodLabel(user.metodo_login),
        }, roleInfo.isAdmin, roleInfo.roles),
        enrollments,
        waitlist,
        roles: roleInfo.roles,
        isAdmin: roleInfo.isAdmin,
      }, { headers: responseCors })
    }

    if (action === "register") {
      const ipLimited = await enforceRateLimit(
        extractClientIp(req),
        { scope: "register_ip", windowSeconds: 300, maxAttempts: 10, blockSeconds: 300 },
        responseCors,
      )
      if (ipLimited) return ipLimited

      const nomeCompleto = normalizeText(body.nomeCompleto)
      const email = normalizeEmail(body.email)
      const numero = normalizeText(body.numero)
      const matricula = normalizeText(body.matricula)
      const password = typeof body.password === "string" ? body.password : ""
      const confirmPassword = typeof body.confirmPassword === "string" ? body.confirmPassword : ""

      const validationMessage = validateRegistrationInput({
        nomeCompleto,
        email,
        numero,
        matricula,
        password,
        confirmPassword,
      })

      if (validationMessage) {
        return jsonResponse({ error: validationMessage }, { status: 400, headers: responseCors })
      }

      const { emailConflict, matriculaConflict } = await findUserConflicts(email, matricula)
      const legacyActivationCandidate = emailConflict?.id && emailConflict.id === matriculaConflict?.id && !emailConflict.password_hash

      const conflictMessage = getConflictMessage(emailConflict, matriculaConflict)
      if (conflictMessage && !legacyActivationCandidate) {
        return jsonResponse({ error: conflictMessage }, { status: 409, headers: responseCors })
      }

      const passwordHash = await hashPassword(password)

      const profileQuery = legacyActivationCandidate
        ? adminClient
          .from("portal_users")
          .update({
            nome_completo: nomeCompleto,
            email,
            numero,
            matricula,
            metodo_login: "senha",
            password_hash: passwordHash,
            ultimo_login_em: new Date().toISOString(),
          })
          .eq("id", emailConflict.id)
        : adminClient
          .from("portal_users")
          .insert({
            nome_completo: nomeCompleto,
            email,
            numero,
            matricula,
            metodo_login: "senha",
            password_hash: passwordHash,
            ultimo_login_em: new Date().toISOString(),
          })

      const { data: profile, error: insertError } = await profileQuery
        .select("id, nome_completo, email, numero, matricula, metodo_login, account_status, created_at, updated_at")
        .single()

      const conflictMessageFromError = getConflictMessageFromError(insertError)
      if (conflictMessageFromError) {
        return jsonResponse({ error: conflictMessageFromError }, { status: 409, headers: responseCors })
      }

      if (insertError) throw insertError

      await adminClient
        .from("portal_user_roles")
        .insert({ user_id: profile.id, role_key: "student", reason: "self_registration" })
        .then(() => undefined, () => undefined)

      const [session, roleInfo] = await Promise.all([
        createSession(profile.id),
        loadUserRoles(adminClient, profile.id, profile.email),
      ])

      return jsonResponse({
        authenticated: true,
        token: session.token,
        expiresAt: session.expiresAt,
        profile: enrichProfile({
          ...(profile as PortalUser),
          metodo_login: getLoginMethodLabel(profile.metodo_login),
        }, roleInfo.isAdmin, roleInfo.roles),
        enrollments: [],
        roles: roleInfo.roles,
        isAdmin: roleInfo.isAdmin,
      }, { headers: responseCors })
    }

    if (action === "update_profile") {
      const { session, errorResponse } = await requireSession(req, adminClient, responseCors, { sha256: sha256Hex })
      if (errorResponse) return errorResponse; if (!session) return jsonResponse({ error: "Sessao invalida." }, { status: 401, headers: responseCors })

      const nomeCompleto = normalizeText(body.nomeCompleto)
      const email = normalizeEmail(body.email)
      const matricula = normalizeText(body.matricula)
      const numero = normalizeText(body.numero)

      if (!nomeCompleto || !email || !numero || !matricula) {
        return jsonResponse({ error: "Preencha nome completo, telefone, e-mail e matricula." }, { status: 400, headers: responseCors })
      }

      if (!EMAIL_PATTERN.test(email)) {
        return jsonResponse({ error: "Informe um email valido." }, { status: 400, headers: responseCors })
      }

      if (!MATRICULA_PATTERN.test(matricula)) {
        return jsonResponse({ error: "Use o formato 123456789/01 para a matricula." }, { status: 400, headers: responseCors })
      }

      const { emailConflict, matriculaConflict } = await findUserConflicts(email, matricula, session.user.id)
      const conflictMessage = getConflictMessage(emailConflict, matriculaConflict)
      if (conflictMessage) {
        return jsonResponse({ error: conflictMessage }, { status: 409, headers: responseCors })
      }

      const { data: profile, error: updateError } = await adminClient
        .from("portal_users")
        .update({
          nome_completo: nomeCompleto,
          email,
          numero,
          matricula,
        })
        .eq("id", session.user.id)
        .select("id, nome_completo, email, numero, matricula, metodo_login, account_status, created_at, updated_at")
        .single()

      const conflictMessageFromError = getConflictMessageFromError(updateError)
      if (conflictMessageFromError) {
        return jsonResponse({ error: conflictMessageFromError }, { status: 409, headers: responseCors })
      }

      if (updateError) throw updateError

      const [enrollments, roleInfo] = await Promise.all([
        loadEnrollments(profile.id),
        loadUserRoles(adminClient, profile.id, profile.email),
      ])

      return jsonResponse({
        authenticated: true,
        profile: enrichProfile({
          ...(profile as PortalUser),
          metodo_login: getLoginMethodLabel(profile.metodo_login),
        }, roleInfo.isAdmin, roleInfo.roles),
        enrollments,
        roles: roleInfo.roles,
        isAdmin: roleInfo.isAdmin,
        expiresAt: session.expiresAt,
      }, { headers: responseCors })
    }

    return jsonResponse({ error: "Acao invalida." }, { status: 400, headers: responseCors })
  } catch (error) {
    console.error("Erro inesperado em portal-auth:", { requestId, error })
    return jsonResponse({
      error: "Nao foi possivel concluir a solicitacao.",
    }, { status: 500, headers: responseCors })
  }
})


