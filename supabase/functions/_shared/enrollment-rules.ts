const DEFAULT_SESSION_DURATION_MS = 2 * 60 * 60 * 1000

export type CourseInterval = {
  startMs: number
  endMs: number
  startsAt: string
}

export type SessionLike = {
  starts_at?: string | null
  ends_at?: string | null
  startsAt?: string | null
  endsAt?: string | null
}

export type CourseConflictTarget = {
  id: string
  title: string
  starts_at?: string | null
  startsAt?: string | null
}

export type ExistingEnrollmentForConflict = {
  courseId: string
  title: string
  startsAt?: string | null
  sessions?: SessionLike[]
}

export type EnrollmentConflictResult = {
  type: "exact_duplicate" | "same_course_turma" | "schedule_overlap"
  code: "DUPLICATE_ENROLLMENT" | "SAME_COURSE_CONFLICT" | "SCHEDULE_CONFLICT"
  conflictCourseTitle: string
  conflictStartsAt?: string
  conflictDateLabel?: string
  message: string
}

export function normalizeBaseCourseName(title: unknown): string {
  return String(title ?? "")
    .trim()
    .replace(/\s*(?:[-–—]\s*)?(?:\(?\s*turma\s*\d+\s*\)?|\(?\s*t\s*\d+\s*\)?)\s*$/i, "")
    .replace(/\.+$/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
}

export function formatConflictDateRecife(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value || "")
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Recife",
  }).format(date)
}

export function getCourseIntervals(
  course: { starts_at?: string | null; startsAt?: string | null },
  sessions: SessionLike[] = [],
): CourseInterval[] {
  const validSessions: CourseInterval[] = []
  for (const session of Array.isArray(sessions) ? sessions : []) {
    const startRaw = String(session?.starts_at ?? session?.startsAt ?? "")
    const endRaw = String(session?.ends_at ?? session?.endsAt ?? "")
    const startMs = Date.parse(startRaw)
    const endMs = Date.parse(endRaw)
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
      validSessions.push({ startMs, endMs, startsAt: startRaw })
    }
  }
  if (validSessions.length > 0) return validSessions

  const fallbackStartRaw = course?.starts_at ?? course?.startsAt ?? null
  const fallbackStartMs = fallbackStartRaw ? Date.parse(String(fallbackStartRaw)) : Number.NaN
  if (Number.isFinite(fallbackStartMs)) {
    return [{
      startMs: fallbackStartMs,
      endMs: fallbackStartMs + DEFAULT_SESSION_DURATION_MS,
      startsAt: String(fallbackStartRaw),
    }]
  }
  return []
}

export function intervalsOverlap(a: CourseInterval, b: CourseInterval): boolean {
  return a.startMs < b.endMs && b.startMs < a.endMs
}

export function detectEnrollmentConflict(
  targetCourse: CourseConflictTarget,
  targetSessions: SessionLike[],
  activeEnrollments: ExistingEnrollmentForConflict[],
): EnrollmentConflictResult | null {
  const targetId = String(targetCourse?.id ?? "").trim()
  const targetBase = normalizeBaseCourseName(targetCourse?.title)
  const targetIntervals = getCourseIntervals(targetCourse, targetSessions)

  for (const existing of activeEnrollments) {
    const existingId = String(existing.courseId ?? "").trim()
    const existingTitle = String(existing.title ?? "").trim()
    if (!existingId) continue

    if (targetId && existingId === targetId) {
      return {
        type: "exact_duplicate",
        code: "DUPLICATE_ENROLLMENT",
        conflictCourseTitle: existingTitle || targetCourse.title,
        message: "Você já está inscrito neste curso.",
      }
    }

    const existingBase = normalizeBaseCourseName(existingTitle)
    if (targetBase && existingBase && targetBase === existingBase) {
      return {
        type: "same_course_turma",
        code: "SAME_COURSE_CONFLICT",
        conflictCourseTitle: existingTitle,
        message: `Não foi possível realizar a inscrição: você já está inscrito em outra turma deste mesmo curso ("${existingTitle}"). Cancele a inscrição anterior em "Ver meus cursos" caso deseje trocar de turma.`,
      }
    }

    const existingIntervals = getCourseIntervals({ startsAt: existing.startsAt }, existing.sessions ?? [])
    for (const tInt of targetIntervals) {
      for (const eInt of existingIntervals) {
        if (intervalsOverlap(tInt, eInt)) {
          const when = formatConflictDateRecife(eInt.startsAt)
          return {
            type: "schedule_overlap",
            code: "SCHEDULE_CONFLICT",
            conflictCourseTitle: existingTitle,
            conflictStartsAt: eInt.startsAt,
            conflictDateLabel: when,
            message: `Não foi possível realizar a inscrição: há conflito de horário com o curso "${existingTitle}" (${when}). Cancele a inscrição conflitante em "Ver meus cursos" caso deseje participar desta turma.`,
          }
        }
      }
    }
  }

  return null
}
