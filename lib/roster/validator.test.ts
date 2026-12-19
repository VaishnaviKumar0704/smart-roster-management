import { describe, expect, it } from "vitest";
import { getDaysInMonth, getWeekday } from "./rules";
import { validateRoster, type ValidateRosterInput } from "./validator";

const baseInput: ValidateRosterInput = {
  year: 2027,
  month: 1,
  employees: [],
  assignments: [],
  processes: [],
  holidays: [],
  leaves: [],
  entries: [],
};

describe("validateRoster", () => {
  it("reports a sole assignee's weekly off as a coverage gap and suggests a candidate", () => {
    const result = validateRoster({
      ...baseInput,
      employees: [
        { id: "e1", name: "Riya Sen", podId: "pod-1", weeklyOffPreference: null, active: true },
        { id: "e2", name: "Aman Das", podId: "pod-1", weeklyOffPreference: null, active: true },
      ],
      assignments: [{ employeeId: "e1", processId: "p1" }],
      processes: [{ id: "p1", name: "CS", brandId: "b1", brandName: "Aamrit Pantry", operatingRule: "ALL_365", minStaffPerDay: 1 }],
      entries: [
        { employeeId: "e1", date: "2027-01-10", status: "WEEKLY_OFF" },
        { employeeId: "e2", date: "2027-01-10", status: "WORKING" },
      ],
    });

    const gap = result.issues.find((issue) => issue.code === "COVERAGE_GAP" && issue.date === "2027-01-10");
    expect(gap).toBeDefined();
    expect(gap?.message).toContain("Riya Sen is on weekly off");
    expect(gap?.candidates?.length).toBeGreaterThan(0);
    expect(gap?.suggestion).toContain("Aman Das");
  });

  it("reports an approved leave that is still marked working", () => {
    const result = validateRoster({
      ...baseInput,
      employees: [
        { id: "e1", name: "Riya Sen", podId: "pod-1", weeklyOffPreference: null, active: true },
        { id: "e2", name: "Aman Das", podId: "pod-1", weeklyOffPreference: null, active: true },
      ],
      assignments: [{ employeeId: "e1", processId: "p1" }, { employeeId: "e2", processId: "p1" }],
      processes: [{ id: "p1", name: "CS", brandId: "b1", brandName: "Aamrit Pantry", operatingRule: "ALL_365", minStaffPerDay: 1 }],
      leaves: [{ employeeId: "e1", date: "2027-01-05", type: "PLANNED_LEAVE", status: "APPROVED" }],
      entries: [
        { employeeId: "e1", date: "2027-01-05", status: "WORKING" },
        { employeeId: "e2", date: "2027-01-05", status: "WORKING" },
      ],
    });

    expect(result.issues.some((issue) => issue.code === "LEAVE_NOT_APPLIED" && issue.date === "2027-01-05")).toBe(true);
  });

  it("does not report a coverage gap on a closed process day", () => {
    const result = validateRoster({
      ...baseInput,
      employees: [{ id: "e1", name: "Riya Sen", podId: "pod-1", weeklyOffPreference: null, active: true }],
      assignments: [{ employeeId: "e1", processId: "p1" }],
      processes: [{ id: "p1", name: "ACC", brandId: "b1", brandName: "Aamrit Pantry", operatingRule: "MON_SAT_EXCEPT_HOLIDAYS", minStaffPerDay: 1 }],
      entries: [{ employeeId: "e1", date: "2027-01-03", status: "WEEKLY_OFF" }],
    });

    expect(result.issues.some((issue) => issue.code === "COVERAGE_GAP" && issue.date === "2027-01-03")).toBe(false);
  });

  it("keeps a preference miss informational and ready to publish when no other issues exist", () => {
    const employees = [
      { id: "e1", name: "Riya Sen", podId: "pod-1", weeklyOffPreference: "SUN", active: true },
      { id: "e2", name: "Aman Das", podId: "pod-1", weeklyOffPreference: "SUN", active: true },
    ];
    const entries = getDaysInMonth(2027, 1).flatMap((date) => {
      const weekday = getWeekday(date);
      return employees.map((employee, index) => ({
        employeeId: employee.id,
        date,
        status: index === 0 ? (weekday === "SAT" ? "WEEKLY_OFF" : "WORKING") : (weekday === "SUN" ? "WEEKLY_OFF" : "WORKING"),
      } as const));
    });
    const result = validateRoster({
      ...baseInput,
      employees,
      assignments: employees.map((employee) => ({ employeeId: employee.id, processId: "p1" })),
      processes: [{ id: "p1", name: "CS", brandId: "b1", brandName: "Aamrit Pantry", operatingRule: "ALL_365", minStaffPerDay: 1 }],
      entries,
    });

    expect(result.issues).toHaveLength(1);
    expect(result.issues[0].severity).toBe("PREFERENCE");
    expect(result.issues[0].code).toBe("PREFERENCE_NOT_MET");
    expect(result.summary).toEqual({ mandatory: 0, warning: 0, preference: 1, readyToPublish: true });
  });
});
