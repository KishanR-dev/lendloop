const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }
  return parsed.toISOString().slice(0, 10) === value;
}

export function validateDateRange(startDate: string, endDate: string): void {
  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate)) {
    throw new Error("Dates must be valid YYYY-MM-DD strings.");
  }
  if (endDate < startDate) {
    throw new Error("Return date must be on or after the start date.");
  }
}

export function toIsoDateString(timestampMs: number): string {
  return new Date(timestampMs).toISOString().slice(0, 10);
}

export function isLoanOverdue(
  status: string,
  endDate: string,
  todayIso: string
): boolean {
  return status === "approved" && endDate < todayIso;
}
