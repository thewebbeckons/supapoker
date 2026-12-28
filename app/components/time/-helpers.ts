/**
 * Pure time-tracking utilities: natural duration parsing, DST-safe calendar
 * and week arithmetic, elapsed timer helpers, and formula-safe CSV export.
 *
 * Kept free of framework imports so `node --test`, server routes, and Vue
 * components can all load it directly. The leading `-` keeps Nuxt's component
 * auto-scanner from registering it as a Vue component.
 */

export const MIN_ENTRY_SECONDS = 60;
export const MAX_ENTRY_SECONDS = 86_400;
export const LONG_TIMER_WARNING_SECONDS = 10 * 3600;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

const SHORT_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const FULL_WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export interface ParsedDurationOk {
  ok: true;
  seconds: number;
  formatted: string;
}

export interface ParsedDurationError {
  ok: false;
  error: string;
}

export type ParsedDurationResult = ParsedDurationOk | ParsedDurationError;

export interface WeekDay {
  date: string;
  shortWeekday: string;
  fullWeekday: string;
  shortMonth: string;
  dayOfMonth: number;
  year: number;
}

export type ReportRangePreset = "this_week" | "last_week" | "this_month";

export interface TimeCsvRow {
  entryDate: string;
  personName: string;
  projectName: string;
  projectKind: string;
  workItemRef: string | null;
  workItemTitle: string | null;
  note: string | null;
  durationSeconds: number;
}

export interface TimeReportProjectBucket {
  project: {
    id: string;
    name: string;
    kind: "project" | "asset";
  };
  totalSeconds: number;
  entryCount: number;
}

export interface TimeReportPersonBucket {
  user: {
    id: string;
    name: string;
    avatar: string | null;
  };
  totalSeconds: number;
  entryCount: number;
}

export interface TimeReportItemBucket {
  workItem: {
    id: string;
    number: number;
    ref: string;
    title: string;
    project: {
      id: string;
      name: string;
      kind: "project" | "asset";
    } | null;
  };
  totalSeconds: number;
  entryCount: number;
}

export interface TimeReport {
  from: string;
  to: string;
  totalSeconds: number;
  entryCount: number;
  byProject: TimeReportProjectBucket[];
  byPerson: TimeReportPersonBucket[];
  byItem: TimeReportItemBucket[];
  withoutItem: {
    totalSeconds: number;
    entryCount: number;
  };
}

/** Formats seconds for confirmation display, preserving odd seconds if present. */
export function formatDurationDetailed(totalSeconds: number): string {
  const whole = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const seconds = whole % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0 || (hours === 0 && seconds === 0)) parts.push(`${minutes}m`);
  if (seconds > 0) parts.push(`${seconds}s`);
  return parts.join(" ");
}

/** Formats a ticking clock as `H:MM:SS` in mono. */
export function formatClock(totalSeconds: number): string {
  const whole = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const seconds = whole % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return `${hours}:${mm}:${ss}`;
}

/**
 * Parses natural time input into whole seconds in `[60, 86400]`.
 * Accepts formats like `1h 30m`, `1h30m`, `1:30`, `1:30:00`, `1.5`, `1.5h`, `90m`.
 */
export function parseDurationInput(raw: string): ParsedDurationResult {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) {
    return { ok: false, error: "Enter a duration such as 1h 30m, 1:30, 1.5, or 90m." };
  }

  let totalSeconds: number | null = null;

  // Colon notation: H:MM or H:MM:SS (e.g. 1:30, 0:45, 2:00:30).
  const colonMatch = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (colonMatch) {
    const hours = Number(colonMatch[1]);
    const minutes = Number(colonMatch[2]);
    const seconds = colonMatch[3] ? Number(colonMatch[3]) : 0;
    if (minutes >= 60 || seconds >= 60) {
      return { ok: false, error: "Minutes and seconds must be under 60." };
    }
    totalSeconds = hours * 3600 + minutes * 60 + seconds;
  }

  // Plain decimal or integer number means hours (e.g. `1.5` -> 1h 30m).
  if (totalSeconds === null && /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(trimmed)) {
    const hours = Number(trimmed);
    if (!Number.isFinite(hours)) {
      return { ok: false, error: "Enter a valid number of hours." };
    }
    totalSeconds = Math.round(hours * 3600);
  }

  // Unit-labelled segments: `1h 30m`, `1h30m`, `90m`, `1.5h`, `2 hours 15 mins`, `1h 20m 30s`.
  if (totalSeconds === null) {
    const tokenPattern = /(\d+(?:\.\d+)?|\.\d+)\s*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)/g;
    let cursor = 0;
    let sum = 0;
    const seen = new Set<"h" | "m" | "s">();
    let valid = true;

    for (const match of trimmed.matchAll(tokenPattern)) {
      const index = match.index ?? 0;
      const between = trimmed.slice(cursor, index);
      if (between.trim() !== "") {
        valid = false;
        break;
      }
      const value = Number(match[1]);
      const unitRaw = match[2] ?? "";
      const unit: "h" | "m" | "s" = unitRaw.startsWith("h")
        ? "h"
        : unitRaw.startsWith("m")
          ? "m"
          : "s";

      if (!Number.isFinite(value) || seen.has(unit)) {
        valid = false;
        break;
      }
      seen.add(unit);
      if (unit === "h") sum += value * 3600;
      else if (unit === "m") sum += value * 60;
      else sum += value;
      cursor = index + match[0].length;
    }

    if (valid && seen.size > 0 && trimmed.slice(cursor).trim() === "") {
      totalSeconds = Math.round(sum);
    }
  }

  if (totalSeconds === null || !Number.isFinite(totalSeconds)) {
    return { ok: false, error: "Couldn't read that duration. Try 1h 30m, 1:30, 1.5, or 90m." };
  }

  if (totalSeconds < MIN_ENTRY_SECONDS) {
    return { ok: false, error: "Duration must be at least 1 minute." };
  }
  if (totalSeconds > MAX_ENTRY_SECONDS) {
    return { ok: false, error: "Duration can't be longer than 24 hours." };
  }

  return {
    ok: true,
    seconds: totalSeconds,
    formatted: formatDurationDetailed(totalSeconds),
  };
}

/** True when `value` is a real `YYYY-MM-DD` calendar date. */
export function isValidDateString(value: string): boolean {
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year
    && utc.getUTCMonth() + 1 === month
    && utc.getUTCDate() === day
  );
}

function parseDateParts(dateStr: string): { year: number; month: number; day: number } {
  if (!isValidDateString(dateStr)) {
    throw new Error(`Invalid date string: ${dateStr}`);
  }
  const match = DATE_RE.exec(dateStr)!;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

/** Converts a valid `YYYY-MM-DD` date string to a UTC day index. */
export function dateStringToUtcDay(dateStr: string): number {
  const { year, month, day } = parseDateParts(dateStr);
  return Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY);
}

/** Converts a UTC day index back to `YYYY-MM-DD`. */
export function utcDayToDateString(dayIndex: number): string {
  const date = new Date(dayIndex * MS_PER_DAY);
  const y = String(date.getUTCFullYear()).padStart(4, "0");
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Formats a `Date` as local `YYYY-MM-DD`. */
export function formatLocalDate(date: Date = new Date()): string {
  const y = String(date.getFullYear()).padStart(4, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Formats a `Date` as UTC `YYYY-MM-DD`. */
export function formatUtcDate(date: Date = new Date()): string {
  const y = String(date.getUTCFullYear()).padStart(4, "0");
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Validates that a client-supplied local date is a real calendar date within
 * one calendar day of the server's UTC date (covers UTC-12 through UTC+14).
 */
export function isWithinOneDayOfServer(entryDate: string, serverNow: Date = new Date()): boolean {
  if (!isValidDateString(entryDate)) return false;
  const entryDay = dateStringToUtcDay(entryDate);
  const serverDay = dateStringToUtcDay(formatUtcDate(serverNow));
  return Math.abs(entryDay - serverDay) <= 1;
}

/** Adds `deltaDays` to a `YYYY-MM-DD` date string without local-DST drift. */
export function addDays(dateStr: string, deltaDays: number): string {
  return utcDayToDateString(dateStringToUtcDay(dateStr) + deltaDays);
}

/** Returns the Monday (`YYYY-MM-DD`) of the Monday-to-Sunday week containing `dateStr`. */
export function getWeekStart(dateStr: string): string {
  const { year, month, day } = parseDateParts(dateStr);
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const offsetFromMonday = (dayOfWeek + 6) % 7;
  return addDays(dateStr, -offsetFromMonday);
}

/** Returns the 7 days (Monday through Sunday) for the week containing `dateStr`. */
export function getWeekDays(dateStr: string): WeekDay[] {
  const monday = getWeekStart(dateStr);
  const mondayDay = dateStringToUtcDay(monday);
  const days: WeekDay[] = [];

  for (let i = 0; i < 7; i += 1) {
    const utc = new Date((mondayDay + i) * MS_PER_DAY);
    const year = utc.getUTCFullYear();
    const monthIndex = utc.getUTCMonth();
    const dayOfMonth = utc.getUTCDate();
    const weekdayIndex = utc.getUTCDay();
    days.push({
      date: utcDayToDateString(mondayDay + i),
      shortWeekday: SHORT_WEEKDAYS[weekdayIndex]!,
      fullWeekday: FULL_WEEKDAYS[weekdayIndex]!,
      shortMonth: SHORT_MONTHS[monthIndex]!,
      dayOfMonth,
      year,
    });
  }

  return days;
}

/** Returns `[firstDay, lastDay]` of the calendar month containing `dateStr`. */
export function getMonthRange(dateStr: string): { from: string; to: string } {
  const { year, month } = parseDateParts(dateStr);
  const from = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const to = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { from, to };
}

/** Computes report preset bounds from the caller's local `todayStr`. */
export function getReportRangePreset(preset: ReportRangePreset, todayStr: string): { from: string; to: string } {
  const weekStart = getWeekStart(todayStr);
  if (preset === "this_week") {
    return { from: weekStart, to: addDays(weekStart, 6) };
  }
  if (preset === "last_week") {
    return { from: addDays(weekStart, -7), to: addDays(weekStart, -1) };
  }
  return getMonthRange(todayStr);
}

/** Formats a date range such as `Dec 29, 2025 – Jan 4, 2026` or `Mar 2 – 8, 2026`. */
export function formatDateRangeLabel(from: string, to: string): string {
  const start = parseDateParts(from);
  const end = parseDateParts(to);
  const startMonth = SHORT_MONTHS[start.month - 1]!;
  const endMonth = SHORT_MONTHS[end.month - 1]!;

  if (start.year === end.year && start.month === end.month) {
    if (start.day === end.day) return `${startMonth} ${start.day}, ${start.year}`;
    return `${startMonth} ${start.day} – ${end.day}, ${start.year}`;
  }
  if (start.year === end.year) {
    return `${startMonth} ${start.day} – ${endMonth} ${end.day}, ${start.year}`;
  }
  return `${startMonth} ${start.day}, ${start.year} – ${endMonth} ${end.day}, ${end.year}`;
}

/** Formats a single `YYYY-MM-DD` date like `Mon, Mar 2`. */
export function formatShortDayLabel(dateStr: string): string {
  const { year, month, day } = parseDateParts(dateStr);
  const weekday = SHORT_WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]!;
  return `${weekday}, ${SHORT_MONTHS[month - 1]!} ${day}`;
}

/** Derives elapsed whole seconds from an ISO `startedAt` timestamp. */
export function computeElapsedSeconds(startedAtIso: string, nowMs: number = Date.now()): number {
  const startedMs = Date.parse(startedAtIso);
  if (!Number.isFinite(startedMs)) return 0;
  return Math.max(0, Math.floor((nowMs - startedMs) / 1000));
}

/** True when a running timer has exceeded 10 hours and should prompt review. */
export function isLongRunningTimer(startedAtIso: string, nowMs: number = Date.now()): boolean {
  return computeElapsedSeconds(startedAtIso, nowMs) > LONG_TIMER_WARNING_SECONDS;
}

const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;
const CSV_NEEDS_QUOTING_RE = /[",\r\n\t]/;

/**
 * Escapes one CSV cell per RFC 4180 and neutralizes spreadsheet formula
 * injection when a cell starts with `=`, `+`, `-`, `@`, tab, or CR.
 */
export function formatCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (FORMULA_TRIGGER_RE.test(text)) {
    text = `'${text}`;
  }
  if (CSV_NEEDS_QUOTING_RE.test(text) || /^\s|\s$/.test(text)) {
    return `"${text.replace(/"/g, "\"\"")}"`;
  }
  return text;
}

export function buildCsvRow(cells: readonly (string | number | null | undefined)[]): string {
  return cells.map(formatCsvCell).join(",");
}

export function buildTimeReportCsv(rows: readonly TimeCsvRow[]): string {
  const header = buildCsvRow([
    "Date",
    "Person",
    "Project",
    "Kind",
    "Work item",
    "Work item title",
    "Note",
    "Duration",
    "Hours",
    "Seconds",
  ]);
  const lines = [header];
  for (const row of rows) {
    const hours = (Math.max(0, row.durationSeconds) / 3600).toFixed(2);
    lines.push(buildCsvRow([
      row.entryDate,
      row.personName,
      row.projectName,
      row.projectKind,
      row.workItemRef ?? "",
      row.workItemTitle ?? "",
      row.note ?? "",
      formatDurationDetailed(row.durationSeconds),
      hours,
      Math.max(0, Math.floor(row.durationSeconds)),
    ]));
  }
  return `${lines.join("\r\n")}\r\n`;
}
