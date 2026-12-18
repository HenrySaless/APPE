import { adminClient, jsonResponse, sha256Hex } from "../_shared/db.ts"
import { buildCorsHeaders, handleCors } from "../_shared/cors.ts"
import { buildGoogleCalendarUrl } from "../_shared/google-calendar.ts"
import { wakeNotificationOutbox } from "../_shared/outbox.ts"
import { requireSession } from "../_shared/auth.ts"
import { detectEnrollmentConflict, type ExistingEnrollmentForConflict } from "../_shared/enrollment-rules.ts"

function formatCourseDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Recife",
  }).format(new Date(value))
}

Deno.serve(async (req) => {
  const corsResponse = handleCors(req)
  if (corsResponse) return corsResponse
  const responseHeaders = buildCorsHeaders(req)

  try {
    if (req.method !== "POST") {
      return jsonResponse({ error: "Metodo nao permitido." }, { status: 405, headers: responseHeaders })
    }

    const { session, errorResponse } = await requireSession(req, adminClient, responseHeaders, { sha256: sha256Hex })
    if (errorResponse) return errorResponse
    if (!session) return jsonResponse({ error: "Sessão inválida." }, { status: 401, headers: responseHeaders })

    const body = await req.json()
    const courseId = String(body.courseId ?? "").trim()
    if (!courseId) {
      return jsonResponse({ error: "Curso invalido." }, { status: 400, headers: responseHeaders })
    }

    const { data: course, error: courseError } = await adminClient
      .from("portal_courses")
      .select("id, title, description, instructor_name, starts_at, modality, location, status, capacity_limit, publication_status, archived_at")
      .eq("id", courseId)
      .maybeSingle()

    if (courseError) throw courseError
    if (!course) {
      return jsonResponse({ error: "Curso nao encontrado." }, { status: 404, headers: responseHeaders })
    }

    if (course.publication_status !== "published" || course.archived_at || course.status === "encerrado") {
      return jsonResponse({ error: "Vagas encerradas para este curso." }, { status: 400, headers: responseHeaders })
    }

    const courseTitle = String(course.title)
    const courseMode = String(course.modality)
    const courseDate = formatCourseDate(course.starts_at)
    const courseLabel = new Intl.DateTimeFormat("pt-BR", {
      month: "long",
      year: "numeric",
      timeZone: "America/Recife",
    }).format(new Date(course.starts_at))
    const courseStatus = String(course.status)
    const courseLocation = course.location ? String(course.location) : null
    const courseInstructor = String(course.instructor_name)

    const { data: sessions, error: sessionsError } = await adminClient.from("portal_course_sessions")
      .select("starts_at,ends_at,location,sort_order").eq("course_id", courseId).order("sort_order").order("starts_at")
    if (sessionsError) throw sessionsError

    const { data: userActiveEnrollments, error: activeEnrollError } = await adminClient
      .from("course_enrollments")
      .select("course_id, course_title")
      .eq("user_id", session.user.id)
      .eq("status", "active")
    if (activeEnrollError) throw activeEnrollError

    const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    const enrolledCourseIds = [...new Set(
      (userActiveEnrollments ?? [])
        .map((row) => String(row.course_id ?? ""))
        .filter((id) => UUID_PATTERN.test(id)),
    )]

    if (enrolledCourseIds.length > 0) {
      const [enrolledCoursesRes, enrolledSessionsRes] = await Promise.all([
        adminClient
          .from("portal_courses")
          .select("id, title, starts_at")
          .in("id", enrolledCourseIds)
          .is("archived_at", null),
        adminClient
          .from("portal_course_sessions")
          .select("course_id, starts_at, ends_at")
          .in("course_id", enrolledCourseIds),
      ])
      if (enrolledCoursesRes.error) throw enrolledCoursesRes.error
      if (enrolledSessionsRes.error) throw enrolledSessionsRes.error

      const sessionsByCourseId = new Map<string, Array<{ starts_at: string; ends_at: string }>>()
      for (const row of enrolledSessionsRes.data ?? []) {
        const key = String(row.course_id)
        const list = sessionsByCourseId.get(key) ?? []
        list.push({ starts_at: row.starts_at, ends_at: row.ends_at })
        sessionsByCourseId.set(key, list)
      }

      const activeForCheck: ExistingEnrollmentForConflict[] = (enrolledCoursesRes.data ?? []).map((c) => ({
        courseId: String(c.id),
        title: String(c.title),
        startsAt: c.starts_at ?? null,
        sessions: sessionsByCourseId.get(String(c.id)) ?? [],
      }))

      const conflict = detectEnrollmentConflict(
        { id: course.id, title: courseTitle, starts_at: course.starts_at },
        sessions ?? [],
        activeForCheck,
      )
      if (conflict) {
        return jsonResponse({
          error: conflict.message,
          code: conflict.code,
          conflictCourseTitle: conflict.conflictCourseTitle,
          conflictDateLabel: conflict.conflictDateLabel ?? null,
        }, { status: 409, headers: responseHeaders })
      }
    }

    const firstSession = sessions?.[0]
    const calendarDate = firstSession ? formatCourseDate(firstSession.starts_at) : courseDate

    const calendarUrl = buildGoogleCalendarUrl({
      title: courseTitle,
      data: calendarDate,
      label: courseLabel,
      local: firstSession?.location || courseLocation,
      modalidade: courseMode,
      startsAt: firstSession?.starts_at || course.starts_at,
      endsAt: firstSession?.ends_at || undefined,
    })

    const { data: enrollmentAttemptData, error: enrollError } = await adminClient
      .rpc("portal_attempt_course_enrollment", {
        p_user_id: session.user.id,
        p_course_id: courseId,
        p_course_title: courseTitle,
        p_course_mode: courseMode,
        p_course_date: courseDate,
        p_course_label: courseLabel,
        p_course_status: courseStatus || null,
        p_course_location: courseLocation,
        p_course_instructor: courseInstructor,
        p_google_calendar_url: calendarUrl,
      })
      .single()

    if (enrollError) throw enrollError
    const enrollmentAttempt = enrollmentAttemptData as {
      enrollment_id: string | null
      enrolled_count: number
      capacity_limit: number
      course_status: string
      outcome: string
    } | null
    if (!enrollmentAttempt) {
      throw new Error("Nao foi possivel registrar a inscricao.")
    }

    if (enrollmentAttempt.outcome === "duplicate") {
      return jsonResponse({ error: "Voce ja esta inscrito neste curso." }, { status: 409, headers: responseHeaders })
    }

    if (enrollmentAttempt.outcome === "closed") {
      return jsonResponse({ error: "Vagas encerradas para este curso." }, { status: 400, headers: responseHeaders })
    }

    wakeNotificationOutbox(crypto.randomUUID())

    return jsonResponse({
      success: true,
      enrollment: enrollmentAttempt.enrollment_id ? {
        id: enrollmentAttempt.enrollment_id,
      } : null,
      enrolledCount: enrollmentAttempt.enrolled_count,
      capacityLimit: enrollmentAttempt.capacity_limit,
      courseStatus: enrollmentAttempt.course_status,
      googleCalendarUrl: calendarUrl,
      emailDelivered: false,
      emailQueued: true,
    }, { headers: responseHeaders })
  } catch (error) {
    return jsonResponse({
      error: "Nao foi possivel concluir a inscricao.",
    }, { status: 500, headers: responseHeaders })
  }
})
