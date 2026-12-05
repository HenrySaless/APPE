function pad(value: number) {
  return String(value).padStart(2, "0")
}

function toGoogleDate(date: Date) {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}`
}

function extractCourseDate(courseDate?: string) {
  const match = courseDate?.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\b/)
  if (!match) return null

  const day = Number(match[1])
  const month = Number(match[2])
  const year = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))

  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null
  }

  return { year, month, day }
}

export function buildGoogleCalendarUrl(course: {
  title: string
  data: string
  label?: string | null
  local?: string | null
  modalidade: string
  startsAt?: string | null
  endsAt?: string | null
}) {
  const courseDate = extractCourseDate(course.data)

  const details = [
    `Curso: ${course.title}`,
    `Modalidade: ${course.modalidade}`,
    `Data: ${course.data}`,
  ]

  if (course.local) {
    details.push(`Local: ${course.local}`)
  }

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `APPE - ${course.title}`,
    details: details.join("\n"),
  })

  if (course.local) {
    params.set("location", course.local)
  }

  const startTimestamp = course.startsAt ? new Date(course.startsAt) : null
  const endTimestamp = course.endsAt ? new Date(course.endsAt) : null
  if (startTimestamp && endTimestamp && Number.isFinite(startTimestamp.getTime())
    && Number.isFinite(endTimestamp.getTime()) && endTimestamp > startTimestamp) {
    const formatUtc = (date: Date) => `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
    params.set("dates", `${formatUtc(startTimestamp)}/${formatUtc(endTimestamp)}`)
  } else if (courseDate) {
    const start = new Date(Date.UTC(courseDate.year, courseDate.month - 1, courseDate.day))
    const end = new Date(Date.UTC(courseDate.year, courseDate.month - 1, courseDate.day + 1))
    params.set("dates", `${toGoogleDate(start)}/${toGoogleDate(end)}`)
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`
}
