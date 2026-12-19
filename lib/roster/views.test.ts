import { describe, expect, it } from "vitest";
import { buildCoverageRow, buildEmployeeCalendar } from "./views";

const process = { id: "p", name: "CS", brandId: "b", operatingRule: "MON_SAT_EXCEPT_HOLIDAYS" as const, minStaffPerDay: 1 };
describe("roster view helpers", () => {
  it("builds met, short, and closed coverage cells", () => {
    const row = buildCoverageRow(process, ["a", "b"], ["2027-01-25", "2027-01-26", "2027-01-24"], [
      { employeeId: "a", date: "2027-01-25", status: "WORKING" },
      { employeeId: "a", date: "2027-01-26", status: "WEEKLY_OFF" },
    ], new Set(["2027-01-26"]));
    expect(row.map(({ state, working, required }) => [state, working, required])).toEqual([["MET", 1, 1], ["CLOSED", 0, 0], ["CLOSED", 0, 0]]);
    expect(buildCoverageRow({ ...process, minStaffPerDay: 2 }, ["a", "b"], ["2027-01-25"], [{ employeeId: "a", date: "2027-01-25", status: "WORKING" }], new Set())[0].state).toBe("SHORT");
  });
  it("builds Monday-first weeks and employee totals", () => {
    const calendar = buildEmployeeCalendar(2027, 1, "a", [
      { employeeId: "a", date: "2027-01-01", status: "WORKING" },
      { employeeId: "a", date: "2027-01-02", status: "WEEKLY_OFF" },
      { employeeId: "a", date: "2027-01-03", status: "HOLIDAY" },
      { employeeId: "a", date: "2027-01-04", status: "LEAVE" },
      { employeeId: "a", date: "2027-01-05", status: "COMP_OFF" },
    ], [{ date: "2027-01-03", name: "Sunday holiday" }]);
    expect(calendar.weeks[0]).toHaveLength(7);
    expect(calendar.weeks[0][0]).toBeNull();
    expect(calendar.weeks[0][4]?.date).toBe("2027-01-01");
    expect(calendar.totals).toEqual({ workingDays: 1, weeklyOffs: 1, holidays: 1, leaves: 1, compOffs: 1 });
  });
});
