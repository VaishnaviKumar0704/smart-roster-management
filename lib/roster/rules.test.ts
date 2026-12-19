import { describe, expect, it } from "vitest";
import {
  buildOperatingCalendar,
  getDaysInMonth,
  getEmployeeDayBlock,
  getPendingLeave,
  getRequiredStaff,
  getWeekday,
  isProcessOperating,
  type RuleProcess,
} from "./rules";

const noHolidays = new Set<string>();
const jan2027Holidays = new Set(["2027-01-26"]);

function process(
  operatingRule: RuleProcess["operatingRule"],
  minStaffOverrides?: unknown,
): RuleProcess {
  return { operatingRule, minStaffPerDay: 1, minStaffOverrides };
}

describe("date helpers", () => {
  it("returns every date in January as a date-only string", () => {
    const days = getDaysInMonth(2027, 1);
    expect(days).toHaveLength(31);
    expect(days[0]).toBe("2027-01-01");
    expect(days.at(-1)).toBe("2027-01-31");
  });

  it("calculates weekdays in UTC", () => {
    expect(getWeekday("2027-01-01")).toBe("FRI");
    expect(getWeekday("2027-01-03")).toBe("SUN");
  });
});

describe("process operating rules", () => {
  it("handles Sunday according to each operating rule", () => {
    const sunday = "2027-01-03";
    expect(isProcessOperating(process("ALL_365"), sunday, noHolidays)).toBe(true);
    expect(isProcessOperating(process("DAILY_EXCEPT_HOLIDAYS"), sunday, noHolidays)).toBe(true);
    expect(isProcessOperating(process("MON_SAT_EXCEPT_HOLIDAYS"), sunday, noHolidays)).toBe(false);
  });

  it("handles the seeded Republic Day holiday according to each rule", () => {
    const republicDay = "2027-01-26";
    expect(isProcessOperating(process("ALL_365"), republicDay, jan2027Holidays)).toBe(true);
    expect(isProcessOperating(process("DAILY_EXCEPT_HOLIDAYS"), republicDay, jan2027Holidays)).toBe(false);
    expect(isProcessOperating(process("MON_SAT_EXCEPT_HOLIDAYS"), republicDay, jan2027Holidays)).toBe(false);
  });

  it("returns zero required staff when a process is closed", () => {
    expect(getRequiredStaff(process("MON_SAT_EXCEPT_HOLIDAYS"), "2027-01-03", noHolidays)).toBe(0);
  });

  it("applies a weekday override", () => {
    const saturdayProcess = process("ALL_365", { SAT: 2 });
    expect(getRequiredStaff(saturdayProcess, "2027-01-23", noHolidays)).toBe(2);
  });

  it("lets an exact seed-format date override beat a weekday override", () => {
    const saleProcess = process("ALL_365", {
      weekdays: { SAT: 2 },
      dates: { "2027-01-23": 4 },
    });
    expect(getRequiredStaff(saleProcess, "2027-01-23", noHolidays)).toBe(4);
    expect(getRequiredStaff(saleProcess, "2027-01-30", noHolidays)).toBe(2);
  });

  it("builds a day-by-day operating calendar", () => {
    const calendar = buildOperatingCalendar(process("DAILY_EXCEPT_HOLIDAYS"), 2027, 1, jan2027Holidays);
    expect(calendar).toHaveLength(31);
    expect(calendar.find((day) => day.date === "2027-01-26")).toEqual({
      date: "2027-01-26",
      weekday: "TUE",
      operating: false,
      requiredStaff: 0,
    });
  });
});

describe("employee leave blocks", () => {
  it("blocks an employee for an approved comp-off", () => {
    const leaves = [{ employeeId: "employee-1", date: "2027-01-12", type: "COMP_OFF" as const, status: "APPROVED" as const }];
    expect(getEmployeeDayBlock("employee-1", "2027-01-12", leaves)).toEqual({
      employeeId: "employee-1",
      date: "2027-01-12",
      type: "COMP_OFF",
    });
  });

  it("does not block for pending leave and exposes it for warnings", () => {
    const leaves = [{ employeeId: "employee-1", date: "2027-01-12", type: "PLANNED_LEAVE" as const, status: "PENDING" as const }];
    expect(getEmployeeDayBlock("employee-1", "2027-01-12", leaves)).toBeNull();
    expect(getPendingLeave("employee-1", "2027-01-12", leaves)).toEqual(leaves[0]);
  });
});
