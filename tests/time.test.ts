import assert from "node:assert/strict";
import test from "node:test";
import {
  addDays,
  buildTimeReportCsv,
  computeElapsedSeconds,
  formatClock,
  formatCsvCell,
  formatDateRangeLabel,
  getMonthRange,
  getReportRangePreset,
  getWeekDays,
  getWeekStart,
  isLongRunningTimer,
  isValidDateString,
  isWithinOneDayOfServer,
  parseDurationInput,
} from "../app/components/time/-helpers.ts";

test("parseDurationInput parses natural formats", () => {
  assert.deepEqual(parseDurationInput("1h 30m"), { ok: true, seconds: 5400, formatted: "1h 30m" });
  assert.deepEqual(parseDurationInput("1h30m"), { ok: true, seconds: 5400, formatted: "1h 30m" });
  assert.deepEqual(parseDurationInput("1:30"), { ok: true, seconds: 5400, formatted: "1h 30m" });
  assert.deepEqual(parseDurationInput("1.5"), { ok: true, seconds: 5400, formatted: "1h 30m" });
  assert.deepEqual(parseDurationInput("1.5h"), { ok: true, seconds: 5400, formatted: "1h 30m" });
  assert.deepEqual(parseDurationInput("90m"), { ok: true, seconds: 5400, formatted: "1h 30m" });
  assert.deepEqual(parseDurationInput("45 mins"), { ok: true, seconds: 2700, formatted: "45m" });
  assert.deepEqual(parseDurationInput("0:15"), { ok: true, seconds: 900, formatted: "15m" });
  assert.deepEqual(parseDurationInput("1:05:30"), { ok: true, seconds: 3930, formatted: "1h 5m 30s" });
  assert.deepEqual(parseDurationInput(".25"), { ok: true, seconds: 900, formatted: "15m" });
  assert.deepEqual(parseDurationInput("24h"), { ok: true, seconds: 86_400, formatted: "24h" });
  assert.deepEqual(parseDurationInput("1m"), { ok: true, seconds: 60, formatted: "1m" });
});

test("parseDurationInput rejects invalid or out-of-range inputs", () => {
  assert.equal(parseDurationInput("").ok, false);
  assert.equal(parseDurationInput("   ").ok, false);
  assert.equal(parseDurationInput("30s").ok, false);
  assert.equal(parseDurationInput("0m").ok, false);
  assert.equal(parseDurationInput("24h 1m").ok, false);
  assert.equal(parseDurationInput("25").ok, false);
  assert.equal(parseDurationInput("1:65").ok, false);
  assert.equal(parseDurationInput("1:5").ok, false);
  assert.equal(parseDurationInput("-1h").ok, false);
  assert.equal(parseDurationInput("1h 2h").ok, false);
  assert.equal(parseDurationInput("about two hours").ok, false);
});

test("calendar date validation and server window check", () => {
  assert.equal(isValidDateString("2026-02-28"), true);
  assert.equal(isValidDateString("2026-02-29"), false);
  assert.equal(isValidDateString("2024-02-29"), true);
  assert.equal(isValidDateString("2026-04-31"), false);
  assert.equal(isValidDateString("2026-13-01"), false);
  assert.equal(isValidDateString("2026-3-5"), false);

  const serverNow = new Date("2026-06-15T00:30:00Z");
  assert.equal(isWithinOneDayOfServer("2026-06-14", serverNow), true);
  assert.equal(isWithinOneDayOfServer("2026-06-15", serverNow), true);
  assert.equal(isWithinOneDayOfServer("2026-06-16", serverNow), true);
  assert.equal(isWithinOneDayOfServer("2026-06-13", serverNow), false);
  assert.equal(isWithinOneDayOfServer("2026-06-17", serverNow), false);
  assert.equal(isWithinOneDayOfServer("2026-02-29", serverNow), false);
});

test("week maths crossing a year boundary", () => {
  // 2025-12-31 is Wednesday; its Mon-Sun week is 2025-12-29 .. 2026-01-04.
  assert.equal(getWeekStart("2025-12-31"), "2025-12-29");
  assert.equal(getWeekStart("2026-01-01"), "2025-12-29");
  assert.equal(getWeekStart("2026-01-04"), "2025-12-29");
  assert.equal(getWeekStart("2026-01-05"), "2026-01-05");

  const days = getWeekDays("2026-01-01");
  assert.deepEqual(
    days.map(day => day.date),
    ["2025-12-29", "2025-12-30", "2025-12-31", "2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04"],
  );
  assert.deepEqual(
    days.map(day => day.shortWeekday),
    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  );
  assert.equal(formatDateRangeLabel("2025-12-29", "2026-01-04"), "Dec 29, 2025 – Jan 4, 2026");

  // Sunday Jan 1, 2023 belongs to the week starting Mon Dec 26, 2022.
  assert.equal(getWeekStart("2023-01-01"), "2022-12-26");
  assert.deepEqual(getReportRangePreset("last_week", "2026-01-01"), {
    from: "2025-12-22",
    to: "2025-12-28",
  });
});

test("week maths across daylight saving time transitions", () => {
  // US spring-forward: Sunday 2026-03-08 (23-hour local day)
  const springWeek = getWeekDays("2026-03-08");
  assert.deepEqual(
    springWeek.map(day => day.date),
    ["2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05", "2026-03-06", "2026-03-07", "2026-03-08"],
  );
  assert.equal(addDays("2026-03-08", 1), "2026-03-09");
  assert.equal(addDays("2026-03-02", 7), "2026-03-09");

  // US fall-back: Sunday 2026-11-01 (25-hour local day)
  const fallWeek = getWeekDays("2026-11-01");
  assert.deepEqual(
    fallWeek.map(day => day.date),
    ["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30", "2026-10-31", "2026-11-01"],
  );
  assert.equal(addDays("2026-10-26", 7), "2026-11-02");
  assert.equal(formatDateRangeLabel("2026-10-26", "2026-11-01"), "Oct 26 – Nov 1, 2026");

  // EU spring-forward: Sunday 2026-03-29
  const euSpring = getWeekDays("2026-03-29");
  assert.equal(euSpring.length, 7);
  assert.equal(euSpring[0]?.date, "2026-03-23");
  assert.equal(euSpring[6]?.date, "2026-03-29");

  // Leap-year February month range
  assert.deepEqual(getMonthRange("2024-02-15"), { from: "2024-02-01", to: "2024-02-29" });
  assert.deepEqual(getMonthRange("2026-02-15"), { from: "2026-02-01", to: "2026-02-28" });
});

test("elapsed clock and long-running timer threshold", () => {
  const start = "2026-06-15T08:00:00.000Z";
  assert.equal(computeElapsedSeconds(start, Date.parse("2026-06-15T09:05:09.000Z")), 3909);
  assert.equal(formatClock(3909), "1:05:09");
  assert.equal(computeElapsedSeconds(start, Date.parse("2026-06-15T07:59:00.000Z")), 0);

  // Exactly 10 hours is not over 10 hours; 10 hours 1 second triggers warning.
  assert.equal(isLongRunningTimer(start, Date.parse("2026-06-15T18:00:00.000Z")), false);
  assert.equal(isLongRunningTimer(start, Date.parse("2026-06-15T18:00:01.000Z")), true);
});

test("CSV quoting and formula injection protection", () => {
  assert.equal(formatCsvCell("plain"), "plain");
  assert.equal(formatCsvCell("hello, world"), "\"hello, world\"");
  assert.equal(formatCsvCell("say \"hi\""), "\"say \"\"hi\"\"\"");
  assert.equal(formatCsvCell("line1\nline2"), "\"line1\nline2\"");

  // Formula injection triggers: =, +, -, @, tab, carriage return
  assert.equal(formatCsvCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
  assert.equal(formatCsvCell("+1+2"), "'+1+2");
  assert.equal(formatCsvCell("-2+3"), "'-2+3");
  assert.equal(formatCsvCell("@cmd"), "'@cmd");
  assert.equal(formatCsvCell("\t=1+1"), "\"'\t=1+1\"");
  assert.equal(formatCsvCell("\r=1+1"), "\"'\r=1+1\"");
  assert.equal(
    formatCsvCell("=HYPERLINK(\"https://example.test\",\"click\")"),
    "\"'=HYPERLINK(\"\"https://example.test\"\",\"\"click\"\")\"",
  );

  const csv = buildTimeReportCsv([
    {
      entryDate: "2026-06-15",
      personName: "Jo, Jr.",
      projectName: "Core API",
      projectKind: "project",
      workItemRef: "OPS-42",
      workItemTitle: "=1+1",
      note: "Fixed \"bug\"\nverified",
      durationSeconds: 5400,
    },
  ]);

  const lines = csv.split("\r\n");
  assert.equal(lines[0], "Date,Person,Project,Kind,Work item,Work item title,Note,Duration,Hours,Seconds");
  assert.equal(
    lines[1],
    "2026-06-15,\"Jo, Jr.\",Core API,project,OPS-42,'=1+1,\"Fixed \"\"bug\"\"\nverified\",1h 30m,1.50,5400",
  );
  assert.equal(lines[2], "");
});
