const DEFAULT_SESSION_DURATION_MS = 2 * 60 * 60 * 1000;

export function normalizeBaseCourseName(title) {
  return String(title || "")
    .trim()
    .replace(/\s*(?:[-–—]\s*)?(?:\(?\s*turma\s*\d+\s*\)?|\(?\s*t\s*\d+\s*\)?)\s*$/i, "")
    .replace(/\.+$/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function formatConflictDateRecife(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || "");
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Recife",
  }).format(date);
}

export function getCourseIntervals(course, sessions = []) {
  const validSessions = [];
  for (const session of Array.isArray(sessions) ? sessions : []) {
    const startMs = Date.parse(String(session?.starts_at || session?.startsAt || ""));
    const endMs = Date.parse(String(session?.ends_at || session?.endsAt || ""));
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
      validSessions.push({
        startMs,
        endMs,
        startsAt: String(session.starts_at || session.startsAt),
      });
    }
  }
  if (validSessions.length > 0) {
    return validSessions;
  }

  const fallbackStartRaw = course?.starts_at || course?.startsAt || null;
  const fallbackStartMs = fallbackStartRaw ? Date.parse(String(fallbackStartRaw)) : Number.NaN;
  if (Number.isFinite(fallbackStartMs)) {
    return [
      {
        startMs: fallbackStartMs,
        endMs: fallbackStartMs + DEFAULT_SESSION_DURATION_MS,
        startsAt: String(fallbackStartRaw),
      },
    ];
  }
  return [];
}

export function intervalsOverlap(a, b) {
  return a.startMs < b.endMs && b.startMs < a.endMs;
}

export function detectEnrollmentConflict(targetCourse, targetSessions, activeEnrollments) {
  const targetId = String(targetCourse?.id || "").trim();
  const targetBase = normalizeBaseCourseName(targetCourse?.title || "");
  const targetIntervals = getCourseIntervals(targetCourse, targetSessions);

  for (const existing of Array.isArray(activeEnrollments) ? activeEnrollments : []) {
    const existingId = String(existing?.courseId || existing?.course_id || existing?.id || "").trim();
    const existingTitle = String(existing?.title || existing?.course_title || "").trim();
    if (!existingId) continue;

    if (targetId && existingId === targetId) {
      return {
        type: "exact_duplicate",
        code: "DUPLICATE_ENROLLMENT",
        conflictCourseTitle: existingTitle || targetCourse?.title || "",
        message: "Você já está inscrito neste curso.",
      };
    }

    const existingBase = normalizeBaseCourseName(existingTitle);
    if (targetBase && existingBase && targetBase === existingBase) {
      return {
        type: "same_course_turma",
        code: "SAME_COURSE_CONFLICT",
        conflictCourseTitle: existingTitle,
        message: `Não foi possível realizar a inscrição: você já está inscrito em outra turma deste mesmo curso ("${existingTitle}"). Cancele a inscrição anterior em "Ver meus cursos" caso deseje trocar de turma.`,
      };
    }

    const existingIntervals = getCourseIntervals(existing, existing?.sessions || []);
    for (const tInt of targetIntervals) {
      for (const eInt of existingIntervals) {
        if (intervalsOverlap(tInt, eInt)) {
          const when = formatConflictDateRecife(eInt.startsAt);
          return {
            type: "schedule_overlap",
            code: "SCHEDULE_CONFLICT",
            conflictCourseTitle: existingTitle,
            conflictStartsAt: eInt.startsAt,
            conflictDateLabel: when,
            message: `Não foi possível realizar a inscrição: há conflito de horário com o curso "${existingTitle}" (${when}). Cancele a inscrição conflitante em "Ver meus cursos" caso deseje participar desta turma.`,
          };
        }
      }
    }
  }

  return null;
}
