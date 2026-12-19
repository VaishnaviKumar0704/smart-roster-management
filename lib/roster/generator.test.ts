import { describe, expect, it } from "vitest";
import { generateRoster, type GenerateRosterInput } from "./generator";

const fullMonthInput: GenerateRosterInput = {
  year: 2027,
  month: 1,
  holidays: [],
  leaves: [],
  employees: [],
  processes: [],
};

function entryFor(input: GenerateRosterInput, employeeId: string, date: string) {
  return generateRoster(input).entries.find((entry) => entry.employeeId === employeeId && entry.date === date);
}

describe("generateRoster", () => {
  it("uses a Sunday off on a Monday-Saturday process without adding another off that week", () => {
    const result = generateRoster({
      ...fullMonthInput,
      month: 2,
      employees: [{ id: "employee-1", weeklyOffPreference: "SAT", assignments: ["weekday-process"] }],
      processes: [{ id: "weekday-process", operatingRule: "MON_SAT_EXCEPT_HOLIDAYS", minStaffPerDay: 1 }],
    });

    const firstWeekEntries = result.entries.filter(
      (entry) => entry.employeeId === "employee-1" && entry.date >= "2027-02-01" && entry.date <= "2027-02-07",
    );
    expect(entryFor({ ...fullMonthInput, month: 2, employees: [{ id: "employee-1", assignments: ["weekday-process"] }], processes: [{ id: "weekday-process", operatingRule: "MON_SAT_EXCEPT_HOLIDAYS", minStaffPerDay: 1 }] }, "employee-1", "2027-02-07")?.status).toBe("WEEKLY_OFF");
    expect(firstWeekEntries.filter((entry) => entry.status === "WEEKLY_OFF")).toHaveLength(1);
  });

  it("keeps approved leave and reports the sole-assignee coverage gap", () => {
    const result = generateRoster({
      ...fullMonthInput,
      employees: [{ id: "employee-1", assignments: ["always-open"] }],
      processes: [{ id: "always-open", operatingRule: "ALL_365", minStaffPerDay: 1 }],
      leaves: [{ employeeId: "employee-1", date: "2027-01-05", type: "PLANNED_LEAVE", status: "APPROVED" }],
    });

    expect(entryFor({ ...fullMonthInput, employees: [{ id: "employee-1", assignments: ["always-open"] }], processes: [{ id: "always-open", operatingRule: "ALL_365", minStaffPerDay: 1 }], leaves: [{ employeeId: "employee-1", date: "2027-01-05", type: "PLANNED_LEAVE", status: "APPROVED" }] }, "employee-1", "2027-01-05")?.status).toBe("LEAVE");
    expect(result.unresolved).toContainEqual({
      processId: "always-open",
      date: "2027-01-05",
      required: 1,
      available: 0,
      reason: "Only 0 of 1 required staff available: sole assignee is on approved leave.",
    });
  });

  it("uses a preferred weekly-off day when coverage remains and avoids it when it creates a gap", () => {
    const sharedProcess = { id: "shared", operatingRule: "ALL_365" as const, minStaffPerDay: 1 };
    const employees = [
      { id: "employee-a", weeklyOffPreference: "SAT", assignments: ["shared"] },
      { id: "employee-b", assignments: ["shared"] },
    ];

    const covered = generateRoster({
      ...fullMonthInput,
      employees,
      processes: [sharedProcess],
    });
    const constrained = generateRoster({
      ...fullMonthInput,
      employees,
      processes: [sharedProcess],
      leaves: [{ employeeId: "employee-b", date: "2027-01-09", type: "PLANNED_LEAVE", status: "APPROVED" }],
    });

    expect(entryFor({ ...fullMonthInput, employees, processes: [sharedProcess] }, "employee-a", "2027-01-09")?.status).toBe("WEEKLY_OFF");
    expect(entryFor({ ...fullMonthInput, employees, processes: [sharedProcess], leaves: [{ employeeId: "employee-b", date: "2027-01-09", type: "PLANNED_LEAVE", status: "APPROVED" }] }, "employee-a", "2027-01-09")?.status).toBe("WORKING");
    expect(covered.unresolved.some((gap) => gap.date === "2027-01-09")).toBe(false);
    expect(constrained.unresolved.some((gap) => gap.date === "2027-01-09")).toBe(false);
  });

  it("preserves locked entries without changing their status", () => {
    const locked = { employeeId: "employee-1", date: "2027-01-06", status: "WORKING" as const, locked: true as const };
    const result = generateRoster({
      ...fullMonthInput,
      employees: [{ id: "employee-1", assignments: ["always-open"] }],
      processes: [{ id: "always-open", operatingRule: "ALL_365", minStaffPerDay: 1 }],
      lockedEntries: [locked],
    });
    expect(entryFor({ ...fullMonthInput, employees: [{ id: "employee-1", assignments: ["always-open"] }], processes: [{ id: "always-open", operatingRule: "ALL_365", minStaffPerDay: 1 }], lockedEntries: [locked] }, "employee-1", "2027-01-06")).toEqual(locked);
    expect(result.entries.find((entry) => entry.date === locked.date && entry.employeeId === locked.employeeId)?.locked).toBe(true);
  });
});
