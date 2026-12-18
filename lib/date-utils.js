export const PORTAL_TIMEZONE = "America/Recife";

export const MONTH_NAMES = [
  "janeiro",
  "fevereiro",
  "marco",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

export function getRecifeDateParts(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: PORTAL_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const map = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") {
      map[part.type] = part.value;
    }
  }

  const year = Number.parseInt(map.year, 10);
  const monthNumber = Number.parseInt(map.month, 10);
  const monthIndex = monthNumber - 1;

  return {
    year,
    monthIndex,
    monthKey: MONTH_NAMES[monthIndex] || "",
    day: Number.parseInt(map.day, 10),
    hour: Number.parseInt(map.hour, 10) % 24,
    minute: Number.parseInt(map.minute, 10),
  };
}

export function formatRecifeDateTime(value) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: PORTAL_TIMEZONE,
  }).format(new Date(value));
}

export function formatRecifeMonthYear(value) {
  return new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: PORTAL_TIMEZONE,
  }).format(new Date(value)).replace(/^./, (letter) => letter.toUpperCase());
}

export function formatRecifeTime(value) {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: PORTAL_TIMEZONE,
  }).format(new Date(value));
}

export const DEFAULT_ACTIVE_YEAR = 2027;

export function getAvailableCourseYears(courses, baseYears = [2027, 2026]) {
  const yearSet = new Set(
    (Array.isArray(baseYears) ? baseYears : []).filter((y) => Number.isInteger(y)),
  );
  for (const course of Array.isArray(courses) ? courses : []) {
    const parts = course?.startsAt ? getRecifeDateParts(course.startsAt) : null;
    const year = parts ? parts.year : Number(course?.year);
    if (Number.isInteger(year) && year >= 2020) {
      yearSet.add(year);
    }
  }
  return [...yearSet].sort((a, b) => b - a);
}

export function filterCoursesByMonthAndYear(courses, filter, targetYear = 2026) {
  const list = Array.isArray(courses) ? courses : [];
  const yearFiltered = targetYear !== null && targetYear !== undefined
    ? list.filter((course) => {
        const parts = course.startsAt ? getRecifeDateParts(course.startsAt) : null;
        const year = parts ? parts.year : course.year;
        if (year !== undefined && year !== null) {
          return Number(year) === Number(targetYear);
        }
        return true;
      })
    : list;

  if (!filter || filter === "todos") return yearFiltered;

  if (filter === "junho") {
    return yearFiltered.filter((course) => {
      const parts = course.startsAt ? getRecifeDateParts(course.startsAt) : null;
      const monthIndex = parts ? parts.monthIndex : MONTH_NAMES.indexOf(course.month);
      return monthIndex >= 5;
    });
  }

  return yearFiltered.filter((course) => {
    const parts = course.startsAt ? getRecifeDateParts(course.startsAt) : null;
    const monthKey = parts ? parts.monthKey : course.month;
    return monthKey === filter;
  });
}
