import { getDaysInMonth, getRequiredStaff, isProcessOperating, type RuleProcess } from "./rules";
import type { ValidationIssue } from "./validator";

export type ImpactEntry = { employeeId: string; date: string; status: "WORKING" | "WEEKLY_OFF" | "HOLIDAY" | "LEAVE" | "COMP_OFF" };
export type ImpactProcess = RuleProcess & { id: string; name: string; brandName: string; employeeIds: string[] };
export type ImpactCandidate = { employeeId: string; name: string; podId: string; note: string; samePod: boolean };
export type ProcessDayImpact = { brandName: string; processName: string; processId: string; date: string; required: number; workingBefore: number; workingAfter: number; assigned: number; status: "STILL_COVERED" | "NEWLY_UNCOVERED" | "ALREADY_UNCOVERED"; candidates: ImpactCandidate[]; suggestion?: string };
export type ImpactVerdict = { brandName: string; processName: string; message: string; uncoveredDays: number };

export function summarizeImpact(input: {
  year: number;
  month: number;
  fromDate: string;
  toDate: string;
  dates?: readonly string[];
  employeePodId?: string;
  processes: readonly ImpactProcess[];
  beforeEntries: readonly ImpactEntry[];
  afterEntries: readonly ImpactEntry[];
  holidays: ReadonlySet<string>;
  coverageIssues?: readonly ValidationIssue[];
}): { processDays: ProcessDayImpact[]; verdicts: ImpactVerdict[] } {
  const dates = input.dates ? [...input.dates] : getDaysInMonth(input.year, input.month).filter((date) => date >= input.fromDate && date <= input.toDate);
  const countWorking = (employeeIds: readonly string[], date: string, entries: readonly ImpactEntry[]) => employeeIds.reduce((count, employeeId) => count + Number(entries.some((entry) => entry.employeeId === employeeId && entry.date === date && entry.status === "WORKING")), 0);
  const processDays: ProcessDayImpact[] = [];
  for (const process of [...input.processes].sort((a, b) => a.brandName.localeCompare(b.brandName) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))) {
    for (const date of dates) {
      if (!isProcessOperating(process, date, input.holidays)) continue;
      const required = getRequiredStaff(process, date, input.holidays);
      const workingBefore = countWorking(process.employeeIds, date, input.beforeEntries);
      const workingAfter = countWorking(process.employeeIds, date, input.afterEntries);
      const status = workingBefore < required ? "ALREADY_UNCOVERED" : workingAfter < required ? "NEWLY_UNCOVERED" : "STILL_COVERED";
      const issue = status === "NEWLY_UNCOVERED" ? input.coverageIssues?.find((item) => item.code === "COVERAGE_GAP" && item.processId === process.id && item.date === date) : undefined;
      processDays.push({ brandName: process.brandName, processName: process.name, processId: process.id, date, required, workingBefore, workingAfter, assigned: process.employeeIds.length, status, candidates: (issue?.candidates ?? []).map((candidate) => ({ ...candidate, samePod: Boolean(input.employeePodId && candidate.podId === input.employeePodId) })), suggestion: issue?.suggestion });
    }
  }
  const verdicts = [...input.processes].sort((a, b) => a.brandName.localeCompare(b.brandName) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)).map((process) => {
    const days = processDays.filter((day) => day.processId === process.id);
    if (days.length === 0) return { brandName: process.brandName, processName: process.name, uncoveredDays: 0, message: `${process.brandName} ${process.name}: no operating days are affected in this date range.` };
    const first = days[0];
    const newlyUncovered = days.filter((day) => day.status === "NEWLY_UNCOVERED");
    if (!newlyUncovered.length) {
      const alreadyUncovered = days.filter((day) => day.status === "ALREADY_UNCOVERED").length;
      if (alreadyUncovered) return { brandName: first.brandName, processName: first.processName, uncoveredDays: 0, message: `${first.brandName} ${first.processName}: coverage was already below its minimum on ${alreadyUncovered} ${alreadyUncovered === 1 ? "day" : "days"}; this change creates no additional gap.` };
      const workingRemaining = Math.min(...days.map((day) => day.workingAfter));
      return { brandName: first.brandName, processName: first.processName, uncoveredDays: 0, message: `${first.brandName} ${first.processName}: the remaining ${workingRemaining} of ${first.assigned} assigned employees keep the required coverage on all ${days.length} ${days.length === 1 ? "day" : "days"}.` };
    }
    const top = newlyUncovered[0].candidates[0];
    const backup = top ? ` Top backup: ${top.name} (${top.samePod ? "same pod, " : ""}${top.note}).` : " No active backup candidate is available.";
    return { brandName: first.brandName, processName: first.processName, uncoveredDays: newlyUncovered.length, message: `${first.brandName} ${first.processName}: ${first.assigned === 1 ? "no one else is assigned" : `${first.workingAfter} of ${first.assigned} assigned employees remain working`}; coverage is lost on ${newlyUncovered.length} ${newlyUncovered.length === 1 ? "day" : "days"}.${backup}` };
  });
  return { processDays, verdicts };
}
