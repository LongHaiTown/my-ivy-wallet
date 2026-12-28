import { describe, expect, it } from "vitest";
import {
  calendarDaysBetween,
  getFinancialPeriodKeyInTimezone,
  getMonthKeyInTimezone,
  parseInputDateTimeToUtcIso,
  toLocalDateString,
  toLocalDateTimeString,
} from "../src/domain/timezone.js";

describe("timezone domain helpers", () => {
  it("converts post-17:00 UTC timestamps to next calendar day in Asia/Ho_Chi_Minh", () => {
    // 2026-12-28T17:30:00Z is 2026-12-29 00:30:00 in +07:00
    const utcLate = "2026-12-28T17:30:00.000Z";
    expect(toLocalDateString(utcLate, "Asia/Ho_Chi_Minh")).toBe("2026-12-29");
    expect(toLocalDateTimeString(utcLate, "Asia/Ho_Chi_Minh")).toBe(
      "2026-12-29 00:30:00"
    );
    expect(toLocalDateString(utcLate, "UTC")).toBe("2026-12-28");
  });

  it("handles month rollover at 17:00 UTC on last day of month in +07:00", () => {
    // 2026-11-30T18:00:00Z is 2026-12-01 01:00:00 in +07:00
    const iso = "2026-11-30T18:00:00.000Z";
    expect(getMonthKeyInTimezone(iso, "Asia/Ho_Chi_Minh")).toBe("2026-12");
    expect(getMonthKeyInTimezone(iso, "UTC")).toBe("2026-11");
  });

  it("computes custom financial period key respecting startDayOfMonth", () => {
    expect(
      getFinancialPeriodKeyInTimezone("2026-12-09T12:00:00+07:00", 10, "Asia/Ho_Chi_Minh")
    ).toBe("2026-11");
    expect(
      getFinancialPeriodKeyInTimezone("2026-12-10T00:05:00+07:00", 10, "Asia/Ho_Chi_Minh")
    ).toBe("2026-12");
    // Year boundary: Jan 5 with startDay=10 -> Dec of previous year
    expect(
      getFinancialPeriodKeyInTimezone("2027-01-05T10:00:00+07:00", 10, "Asia/Ho_Chi_Minh")
    ).toBe("2026-12");
  });

  it("parses date-only, naive local datetime, and offset ISO inputs into UTC ISO", () => {
    // Date-only -> 12:00:00+07:00 -> 05:00:00Z
    expect(parseInputDateTimeToUtcIso("2026-12-28", "Asia/Ho_Chi_Minh")).toBe(
      "2026-12-28T05:00:00.000Z"
    );
    // Naive local datetime -> 2026-12-28 21:30:00+07:00 -> 14:30:00Z
    expect(
      parseInputDateTimeToUtcIso("2026-12-28T21:30:00", "Asia/Ho_Chi_Minh")
    ).toBe("2026-12-28T14:30:00.000Z");
    // Explicit offset preserved
    expect(
      parseInputDateTimeToUtcIso("2026-12-28T21:30:00+07:00", "Asia/Ho_Chi_Minh")
    ).toBe("2026-12-28T14:30:00.000Z");
  });

  it("computes calendar days between YYYY-MM-DD strings", () => {
    expect(calendarDaysBetween("2026-09-12", "2026-09-15")).toBe(3);
    expect(calendarDaysBetween("2026-09-16", "2026-09-12")).toBe(4);
    expect(calendarDaysBetween("2026-12-31", "2027-01-02")).toBe(2);
  });
});
