import { describe, expect, it } from "vitest";
import { summarizeImpact, type ImpactEntry, type ImpactProcess } from "./change-impact";

const process = (rule: ImpactProcess["operatingRule"] = "ALL_365"): ImpactProcess => ({ id: "p", brandName: "Dhoop & Dew", name: "CS", operatingRule: rule, minStaffPerDay: 1, employeeIds: ["e1", "e2"] });
const entries = (workingIds: string[], date = "2027-01-04"): ImpactEntry[] => workingIds.map((employeeId) => ({ employeeId, date, status: "WORKING" }));
const summarize = (processes: ImpactProcess[], before: ImpactEntry[], after: ImpactEntry[], fromDate = "2027-01-04", toDate = fromDate) => summarizeImpact({ year: 2027, month: 1, fromDate, toDate, processes, beforeEntries: before, afterEntries: after, holidays: new Set() });

describe("summarizeImpact", () => {
  it("keeps a process covered when a second assignee is working", () => {
    const result = summarize([process()], entries(["e1", "e2"]), entries(["e2"]));
    expect(result.processDays[0].status).toBe("STILL_COVERED");
    expect(result.verdicts[0].uncoveredDays).toBe(0);
  });
  it("marks a sole assignee becoming unavailable as newly uncovered", () => {
    const sole = { ...process(), employeeIds: ["e1"] };
    expect(summarize([sole], entries(["e1"]), []).processDays[0].status).toBe("NEWLY_UNCOVERED");
  });
  it("keeps a pre-existing gap classified as already uncovered", () => {
    const sole = { ...process(), employeeIds: ["e1"] };
    expect(summarize([sole], [], []).processDays[0].status).toBe("ALREADY_UNCOVERED");
  });
  it("ignores a closed process day", () => {
    const monSat = { ...process("MON_SAT_EXCEPT_HOLIDAYS"), employeeIds: ["e1"] };
    const result = summarize([monSat], entries(["e1"], "2027-01-03"), [], "2027-01-03");
    expect(result.processDays).toHaveLength(0);
  });
});
