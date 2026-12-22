import { describe, expect, it } from "vitest";
import {
  isLoanOverdue,
  isValidIsoDate,
  toIsoDateString,
  validateDateRange,
} from "./dates";

describe("date helpers", () => {
  it("validates ISO YYYY-MM-DD dates", () => {
    expect(isValidIsoDate("2026-12-22")).toBe(true);
    expect(isValidIsoDate("2026-02-30")).toBe(false);
    expect(isValidIsoDate("12/22/2026")).toBe(false);
  });

  it("enforces endDate >= startDate", () => {
    expect(() => validateDateRange("2026-12-22", "2026-12-25")).not.toThrow();
    expect(() => validateDateRange("2026-12-25", "2026-12-22")).toThrow(
      "Return date must be on or after the start date."
    );
  });

  it("detects overdue approved loans accurately", () => {
    expect(isLoanOverdue("approved", "2026-12-20", "2026-12-22")).toBe(true);
    expect(isLoanOverdue("approved", "2026-12-22", "2026-12-22")).toBe(false);
    expect(isLoanOverdue("returned", "2026-12-20", "2026-12-22")).toBe(false);
    expect(toIsoDateString(Date.UTC(2026, 11, 22))).toBe("2026-12-22");
  });
});
