const DEFAULT_ICS_DURATION_MS = 2 * 60 * 60 * 1000;

function pad(value) {
  return String(value).padStart(2, "0");
}

export function formatIcsUtcDate(date) {
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}`
    + `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

export function escapeIcsText(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function parseRecifeDisplayDate(courseDate) {
  const match = String(courseDate || "").match(
    /\b(\d{1,2})\/(\d{1,2})\/(20\d{2})(?:[,\s]+(\d{1,2}):(\d{2}))?/,
  );
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const hour = match[4] !== undefined ? Number(match[4]) : 8;
  const minute = match[5] !== undefined ? Number(match[5]) : 0;
  // America/Recife is UTC-3 year-round (no DST)
  const utcMs = Date.UTC(year, month - 1, day, hour + 3, minute, 0);
  const date = new Date(utcMs);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function slugifyIcsFilename(title) {
  const base = String(title || "curso-appe")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return `${base || "curso-appe"}.ics`;
}

export function buildCourseIcsContent(course, now = new Date()) {
  const title = String(course?.title || course?.course_title || "Curso APPE").trim();
  const modality = String(course?.modality || course?.course_mode || "").trim();
  const location = String(course?.location || course?.course_location || (modality === "online" ? "Online" : "")).trim();
  const meetingUrl = String(course?.meetingUrl || course?.meeting_url || "").trim();
  const courseDateLabel = String(course?.dateLabel || course?.course_date || course?.data || "").trim();
  const uidBase = String(course?.id || course?.course_id || slugifyIcsFilename(title).replace(/\.ics$/, ""));

  let startDate = null;
  if (course?.startsAt || course?.starts_at) {
    const parsed = new Date(course.startsAt || course.starts_at);
    if (!Number.isNaN(parsed.getTime())) startDate = parsed;
  }
  if (!startDate && courseDateLabel) {
    startDate = parseRecifeDisplayDate(courseDateLabel);
  }
  if (!startDate) {
    startDate = new Date(now.getTime());
  }

  let endDate = null;
  if (course?.endsAt || course?.ends_at) {
    const parsedEnd = new Date(course.endsAt || course.ends_at);
    if (!Number.isNaN(parsedEnd.getTime()) && parsedEnd > startDate) {
      endDate = parsedEnd;
    }
  }
  if (!endDate) {
    endDate = new Date(startDate.getTime() + DEFAULT_ICS_DURATION_MS);
  }

  const descriptionLines = [`Curso: ${title}`];
  if (modality) descriptionLines.push(`Modalidade: ${modality}`);
  if (courseDateLabel) descriptionLines.push(`Data: ${courseDateLabel}`);
  if (location) descriptionLines.push(`Local: ${location}`);
  if (meetingUrl) descriptionLines.push(`Link da aula: ${meetingUrl}`);
  descriptionLines.push("Academia de Polícia Penal de Pernambuco (APPE)");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//APPE//Portal de Capacitacao//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${escapeIcsText(uidBase)}@appe.app.br`,
    `DTSTAMP:${formatIcsUtcDate(now)}`,
    `DTSTART:${formatIcsUtcDate(startDate)}`,
    `DTEND:${formatIcsUtcDate(endDate)}`,
    `SUMMARY:${escapeIcsText(`APPE - ${title}`)}`,
    `DESCRIPTION:${escapeIcsText(descriptionLines.join("\n"))}`,
  ];

  if (location) {
    lines.push(`LOCATION:${escapeIcsText(location)}`);
  }
  if (meetingUrl) {
    lines.push(`URL:${meetingUrl}`);
  }

  lines.push(
    "BEGIN:VALARM",
    "TRIGGER:-PT24H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeIcsText(`Lembrete APPE: ${title}`)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  );

  return `${lines.join("\r\n")}\r\n`;
}

export function downloadCourseIcs(course) {
  const content = buildCourseIcsContent(course);
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = slugifyIcsFilename(course?.title || course?.course_title);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
