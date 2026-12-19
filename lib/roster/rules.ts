export type Weekday = "SUN" | "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT";

export type OperatingRule =
  | "ALL_365"
  | "DAILY_EXCEPT_HOLIDAYS"
  | "MON_SAT_EXCEPT_HOLIDAYS";

export type RuleProcess = {
  operatingRule: OperatingRule;
  minStaffPerDay: number;
  minStaffOverrides?: unknown;
};

export type RuleLeave = {
  employeeId: string;
  date: string;
  type: "PLANNED_LEAVE" | "COMP_OFF";
  status: "APPROVED" | "PENDING";
};

export type EmployeeDayBlock = {
  employeeId: string;
  date: string;
  type: "LEAVE" | "COMP_OFF";
};

export type PendingLeave = RuleLeave & { status: "PENDING" };

export type OperatingDay = {
  date: string;
  weekday: Weekday;
  operating: boolean;
  requiredStaff: number;
};

const weekdays: Weekday[] = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

function parseDate(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) throw new RangeError(`Invalid date-only string: ${dateStr}`);

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new RangeError(`Invalid calendar date: ${dateStr}`);
  }
  return date;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function staffValue(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0
    ? value
    : undefined;
}

function overrideValue(overrides: unknown, dateStr: string, weekday: Weekday) {
  if (!isRecord(overrides)) return undefined;

  const dates = isRecord(overrides.dates) ? overrides.dates : undefined;
  const exactDate = staffValue(dates?.[dateStr]) ?? staffValue(overrides[dateStr]);
  if (exactDate !== undefined) return exactDate;

  const weekdaysByName = isRecord(overrides.weekdays) ? overrides.weekdays : undefined;
  return staffValue(weekdaysByName?.[weekday]) ?? staffValue(overrides[weekday]);
}

export function getDaysInMonth(year: number, month: number): string[] {
  if (!Number.isInteger(year) || year < 0 || year > 9999) {
    throw new RangeError("Year must be an integer from 0000 to 9999.");
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError("Month must be an integer from 1 to 12.");
  }

  const firstOfNextMonth = new Date(0);
  firstOfNextMonth.setUTCHours(0, 0, 0, 0);
  firstOfNextMonth.setUTCFullYear(year, month, 1);
  firstOfNextMonth.setUTCDate(0);
  const daysInMonth = firstOfNextMonth.getUTCDate();

  return Array.from({ length: daysInMonth }, (_, index) => {
    const day = String(index + 1).padStart(2, "0");
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${day}`;
  });
}

export function getWeekday(dateStr: string): Weekday {
  return weekdays[parseDate(dateStr).getUTCDay()];
}

export function isProcessOperating(
  process: RuleProcess,
  dateStr: string,
  holidaySet: ReadonlySet<string>,
): boolean {
  const weekday = getWeekday(dateStr);
  const isHoliday = holidaySet.has(dateStr);

  switch (process.operatingRule) {
    case "ALL_365":
      return true;
    case "DAILY_EXCEPT_HOLIDAYS":
      return !isHoliday;
    case "MON_SAT_EXCEPT_HOLIDAYS":
      return weekday !== "SUN" && !isHoliday;
  }
}

export function getRequiredStaff(
  process: RuleProcess,
  dateStr: string,
  holidaySet: ReadonlySet<string>,
): number {
  if (!isProcessOperating(process, dateStr, holidaySet)) return 0;
  const override = overrideValue(process.minStaffOverrides, dateStr, getWeekday(dateStr));
  return override ?? process.minStaffPerDay;
}

export function getEmployeeDayBlock(
  employeeId: string,
  dateStr: string,
  leaves: readonly RuleLeave[],
): EmployeeDayBlock | null {
  parseDate(dateStr);
  const approved = leaves.find(
    (leave) => leave.employeeId === employeeId && leave.date === dateStr && leave.status === "APPROVED",
  );
  if (!approved) return null;
  return {
    employeeId,
    date: dateStr,
    type: approved.type === "COMP_OFF" ? "COMP_OFF" : "LEAVE",
  };
}

export function getPendingLeave(
  employeeId: string,
  dateStr: string,
  leaves: readonly RuleLeave[],
): PendingLeave | null {
  parseDate(dateStr);
  return leaves.find(
    (leave): leave is PendingLeave =>
      leave.employeeId === employeeId && leave.date === dateStr && leave.status === "PENDING",
  ) ?? null;
}

export function buildOperatingCalendar(
  process: RuleProcess,
  year: number,
  month: number,
  holidays: ReadonlySet<string>,
): OperatingDay[] {
  return getDaysInMonth(year, month).map((date) => {
    const operating = isProcessOperating(process, date, holidays);
    return {
      date,
      weekday: getWeekday(date),
      operating,
      requiredStaff: operating ? getRequiredStaff(process, date, holidays) : 0,
    };
  });
}
