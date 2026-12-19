import {
  getDaysInMonth,
  getRequiredStaff,
  getWeekday,
  isProcessOperating,
  type OperatingRule,
  type RuleLeave,
} from "./rules";
import type { RosterStatus } from "./generator";

export type ValidationEmployee = {
  id: string;
  name: string;
  podId: string;
  weeklyOffPreference: string | null;
  active: boolean;
};

export type ValidationAssignment = {
  employeeId: string;
  processId: string;
};

export type ValidationProcess = {
  id: string;
  name: string;
  brandId: string;
  brandName: string;
  operatingRule: OperatingRule;
  minStaffPerDay: number;
  minStaffOverrides?: unknown;
};

export type ValidationEntry = {
  employeeId: string;
  date: string;
  status: RosterStatus;
};

export type ValidationCandidate = {
  employeeId: string;
  name: string;
  podId: string;
  note: string;
};

export type ValidationSeverity = "MANDATORY" | "WARNING" | "PREFERENCE";

export type ValidationIssue = {
  severity: ValidationSeverity;
  code: string;
  date?: string;
  brandName?: string;
  processId?: string;
  processName?: string;
  employeeId?: string;
  message: string;
  suggestion?: string;
  candidates?: ValidationCandidate[];
};

export type ValidateRosterInput = {
  year: number;
  month: number;
  employees: readonly ValidationEmployee[];
  assignments: readonly ValidationAssignment[];
  processes: readonly ValidationProcess[];
  holidays: readonly string[] | ReadonlySet<string>;
  leaves: readonly RuleLeave[];
  entries: readonly ValidationEntry[];
};

export type ValidateRosterResult = {
  issues: ValidationIssue[];
  summary: {
    mandatory: number;
    warning: number;
    preference: number;
    readyToPublish: boolean;
  };
};

const statusLabel: Record<RosterStatus, string> = {
  WORKING: "working",
  WEEKLY_OFF: "on weekly off",
  HOLIDAY: "on holiday",
  LEAVE: "on approved leave",
  COMP_OFF: "on approved comp-off",
};

const severityOrder: Record<ValidationSeverity, number> = {
  MANDATORY: 0,
  WARNING: 1,
  PREFERENCE: 2,
};

const compare = (left: string, right: string) => left < right ? -1 : left > right ? 1 : 0;
const dayEntryKey = (employeeId: string, date: string) => `${employeeId}\u0000${date}`;

function dateLabel(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const monthName = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][month - 1];
  return `${day} ${monthName} ${year}`;
}

function weekSegments(days: readonly string[]) {
  const weeks: string[][] = [];
  for (const date of days) {
    if (weeks.length === 0 || getWeekday(date) === "MON") weeks.push([]);
    weeks[weeks.length - 1].push(date);
  }
  return weeks;
}

function unavailableReason(employee: ValidationEmployee, entry: ValidationEntry | undefined) {
  if (!entry) return `${employee.name} has no roster entry`;
  return `${employee.name} is ${statusLabel[entry.status]}`;
}

export function validateRoster(input: ValidateRosterInput): ValidateRosterResult {
  const days = getDaysInMonth(input.year, input.month);
  const monthDates = new Set(days);
  const holidaySet = new Set(input.holidays);
  const employees = [...input.employees].sort((a, b) => compare(a.id, b.id));
  const activeEmployees = employees.filter((employee) => employee.active);
  const activeEmployeeById = new Map(activeEmployees.map((employee) => [employee.id, employee]));
  const processes = [...input.processes].sort((a, b) => compare(a.id, b.id));
  const processById = new Map(processes.map((process) => [process.id, process]));
  const assignmentsByProcess = new Map<string, string[]>();
  const processIdsByEmployee = new Map<string, string[]>();
  for (const process of processes) assignmentsByProcess.set(process.id, []);
  for (const assignment of input.assignments) {
    if (!activeEmployeeById.has(assignment.employeeId) || !processById.has(assignment.processId)) continue;
    assignmentsByProcess.get(assignment.processId)?.push(assignment.employeeId);
    processIdsByEmployee.set(assignment.employeeId, [
      ...(processIdsByEmployee.get(assignment.employeeId) ?? []),
      assignment.processId,
    ]);
  }
  for (const [processId, assignees] of assignmentsByProcess) {
    assignmentsByProcess.set(processId, [...new Set(assignees)].sort(compare));
  }
  for (const [employeeId, processIds] of processIdsByEmployee) {
    processIdsByEmployee.set(employeeId, [...new Set(processIds)].sort(compare));
  }

  const entryByEmployeeDate = new Map<string, ValidationEntry>();
  for (const entry of [...input.entries].sort((a, b) =>
    compare(a.date, b.date) || compare(a.employeeId, b.employeeId) || compare(a.status, b.status),
  )) {
    if (monthDates.has(entry.date)) {
      const key = dayEntryKey(entry.employeeId, entry.date);
      if (!entryByEmployeeDate.has(key)) entryByEmployeeDate.set(key, entry);
    }
  }

  const issues: ValidationIssue[] = [];

  for (const process of processes) {
    if ((assignmentsByProcess.get(process.id) ?? []).length === 0) {
      issues.push({
        severity: "MANDATORY",
        code: "NO_ASSIGNEE",
        brandName: process.brandName,
        processId: process.id,
        processName: process.name,
        message: `${process.brandName} ${process.name} has no active employees assigned.`,
        suggestion: "Assign at least one active employee to this process.",
        candidates: [],
      });
    }
  }

  for (const employee of activeEmployees) {
    for (const date of days) {
      if (!entryByEmployeeDate.has(dayEntryKey(employee.id, date))) {
        issues.push({
          severity: "MANDATORY",
          code: "MISSING_ENTRY",
          date,
          employeeId: employee.id,
          message: `${employee.name} has no roster entry on ${dateLabel(date)}.`,
          suggestion: "Generate the roster or add a roster entry for this day.",
        });
      }
    }
  }

  const pendingLeaves = input.leaves
    .filter((leave) => leave.status === "PENDING" && monthDates.has(leave.date))
    .sort((a, b) => compare(a.date, b.date) || compare(a.employeeId, b.employeeId));

  for (const leave of input.leaves) {
    if (leave.status !== "APPROVED" || !monthDates.has(leave.date)) continue;
    const entry = entryByEmployeeDate.get(dayEntryKey(leave.employeeId, leave.date));
    if (entry?.status !== "LEAVE" && entry?.status !== "COMP_OFF") {
      const employee = employees.find((candidate) => candidate.id === leave.employeeId);
      issues.push({
        severity: "MANDATORY",
        code: "LEAVE_NOT_APPLIED",
        date: leave.date,
        employeeId: leave.employeeId,
        message: `${employee?.name ?? "An employee"} has approved ${leave.type === "COMP_OFF" ? "comp-off" : "leave"} on ${dateLabel(leave.date)}, but the roster marks ${entry?.status.toLowerCase().replaceAll("_", " ") ?? "no entry"}.`,
        suggestion: "Set this roster day to Leave or Comp-off.",
      });
    }
  }

  for (const employee of activeEmployees) {
    for (const week of weekSegments(days)) {
      if (week.length !== 7) continue;
      const hasNonWorkingDay = week.some((date) => {
        const status = entryByEmployeeDate.get(dayEntryKey(employee.id, date))?.status;
        return status === "WEEKLY_OFF" || status === "LEAVE" || status === "COMP_OFF" || status === "HOLIDAY";
      });
      if (!hasNonWorkingDay) {
        issues.push({
          severity: "MANDATORY",
          code: "NO_WEEKLY_OFF",
          date: week[0],
          employeeId: employee.id,
          message: `${employee.name} has no weekly off, leave, comp-off, or holiday in the week starting ${dateLabel(week[0])}.`,
          suggestion: "Schedule at least one non-working day during this Monday-to-Sunday week.",
        });
      }
    }
  }

  for (const process of processes) {
    const assignedIds = assignmentsByProcess.get(process.id) ?? [];
    for (const date of days) {
      if (!isProcessOperating(process, date, holidaySet)) continue;
      const required = getRequiredStaff(process, date, holidaySet);
      const workingEmployees = assignedIds
        .map((employeeId) => activeEmployeeById.get(employeeId))
        .filter((employee): employee is ValidationEmployee =>
          Boolean(employee && entryByEmployeeDate.get(dayEntryKey(employee.id, date))?.status === "WORKING"),
        );
      if (workingEmployees.length >= required) continue;

      const unavailable = assignedIds
        .filter((employeeId) => !workingEmployees.some((employee) => employee.id === employeeId))
        .map((employeeId) => {
          const employee = activeEmployeeById.get(employeeId);
          return employee ? unavailableReason(employee, entryByEmployeeDate.get(dayEntryKey(employeeId, date))) : "an assigned employee is unavailable";
        });
      const staffWord = required === 1 ? "person" : "people";
      const workingWord = workingEmployees.length === 1 ? "is" : "are";
      const unavailableText = unavailable.length ? unavailable.join("; ") : "no assigned employees are available";
      const candidates = activeEmployees
        .filter((candidate) => {
          if (assignedIds.includes(candidate.id)) return false;
          const status = entryByEmployeeDate.get(dayEntryKey(candidate.id, date))?.status;
          return status !== "LEAVE" && status !== "COMP_OFF";
        })
        .map((candidate) => {
          const status = entryByEmployeeDate.get(dayEntryKey(candidate.id, date))?.status;
          const sameBrand = (processIdsByEmployee.get(candidate.id) ?? []).some((candidateProcessId) =>
            processById.get(candidateProcessId)?.brandId === process.brandId,
          );
          const samePod = workingEmployees.some((assignee) => assignee.podId === candidate.podId) ||
            assignedIds.some((assigneeId) => activeEmployeeById.get(assigneeId)?.podId === candidate.podId);
          const note = status === "WORKING"
            ? "working"
            : status === "WEEKLY_OFF"
              ? "on weekly off, would need a swap"
              : status === "HOLIDAY"
                ? "on holiday, would need a swap"
                : "no roster entry";
          return { candidate, sameBrand, samePod, note };
        })
        .sort((a, b) =>
          Number(b.sameBrand) - Number(a.sameBrand) ||
          Number(b.samePod) - Number(a.samePod) ||
          compare(a.candidate.id, b.candidate.id),
        )
        .slice(0, 5)
        .map(({ candidate, note }) => ({ employeeId: candidate.id, name: candidate.name, podId: candidate.podId, note }));
      const topCandidate = candidates[0];

      issues.push({
        severity: "MANDATORY",
        code: "COVERAGE_GAP",
        date,
        brandName: process.brandName,
        processId: process.id,
        processName: process.name,
        message: `${process.brandName} ${process.name} needs ${required} ${staffWord} on ${dateLabel(date)} but ${workingEmployees.length} ${workingWord} working: ${unavailableText}.`,
        suggestion: topCandidate
          ? `Consider assigning ${topCandidate.name} to ${process.brandName} ${process.name}${topCandidate.note === "working" ? " after reviewing their current coverage" : " with a schedule swap"}.`
          : "No other active employee is available to cover this process.",
        candidates,
      });
    }
  }

  for (const employee of activeEmployees) {
    const weeklyOffs = days.filter((date) =>
      entryByEmployeeDate.get(dayEntryKey(employee.id, date))?.status === "WEEKLY_OFF",
    );
    const preference = employee.weeklyOffPreference?.toUpperCase();
    const missedDates = preference ? weeklyOffs.filter((date) => getWeekday(date) !== preference) : [];
    if (preference && missedDates.length) {
      const examples = missedDates.slice(0, 3).map(dateLabel).join(", ");
      issues.push({
        severity: "PREFERENCE",
        code: "PREFERENCE_NOT_MET",
        date: missedDates[0],
        employeeId: employee.id,
        message: `${employee.name} had ${missedDates.length} weekly off${missedDates.length === 1 ? "" : "s"} outside their preferred ${preference}${missedDates.length === 1 ? "" : ` (including ${examples})`}.`,
        suggestion: `Use ${preference} for a future weekly off when coverage allows.`,
      });
    }
  }

  for (const date of days) {
    for (const employee of activeEmployees) {
      if (entryByEmployeeDate.get(dayEntryKey(employee.id, date))?.status !== "WORKING") continue;
      const soleWorkingProcesses = (processIdsByEmployee.get(employee.id) ?? [])
        .map((processId) => processById.get(processId))
        .filter((process): process is ValidationProcess => Boolean(process && isProcessOperating(process, date, holidaySet)))
        .filter((process) => {
          const workingCount = (assignmentsByProcess.get(process.id) ?? []).filter((employeeId) =>
            entryByEmployeeDate.get(dayEntryKey(employeeId, date))?.status === "WORKING",
          ).length;
          return workingCount === 1;
        });
      const brands = new Map<string, { brandName: string; processes: string[] }>();
      for (const process of soleWorkingProcesses) {
        const brand = brands.get(process.brandId) ?? { brandName: process.brandName, processes: [] };
        brand.processes.push(process.name);
        brands.set(process.brandId, brand);
      }
      if (brands.size >= 2) {
        const brandSummary = [...brands.values()]
          .sort((a, b) => compare(a.brandName, b.brandName))
          .map((brand) => `${brand.brandName} (${[...new Set(brand.processes)].sort(compare).join(", ")})`)
          .join(" and ");
        issues.push({
          severity: "WARNING",
          code: "OVERLAP",
          date,
          brandName: "Cross-brand",
          processName: "Concurrent sole coverage",
          employeeId: employee.id,
          message: `${employee.name} is the only working assignee for ${brandSummary} on ${dateLabel(date)}.`,
          suggestion: "Review coverage across these brands or add a backup assignee.",
        });
      }
    }
  }

  for (const leave of pendingLeaves) {
    if (!activeEmployeeById.has(leave.employeeId)) continue;
    const employeeEntry = entryByEmployeeDate.get(dayEntryKey(leave.employeeId, leave.date));
    if (employeeEntry?.status !== "WORKING") continue;
    for (const processId of processIdsByEmployee.get(leave.employeeId) ?? []) {
      const process = processById.get(processId);
      if (!process || !isProcessOperating(process, leave.date, holidaySet)) continue;
      const required = getRequiredStaff(process, leave.date, holidaySet);
      const available = (assignmentsByProcess.get(processId) ?? []).filter((employeeId) =>
        entryByEmployeeDate.get(dayEntryKey(employeeId, leave.date))?.status === "WORKING",
      ).length;
      if (available >= required && available - 1 < required) {
        issues.push({
          severity: "WARNING",
          code: "PENDING_LEAVE_RISK",
          date: leave.date,
          brandName: process.brandName,
          processId: process.id,
          processName: process.name,
          employeeId: leave.employeeId,
          message: `Approving ${activeEmployeeById.get(leave.employeeId)?.name}'s pending leave would leave ${process.brandName} ${process.name} with ${available - 1} of ${required} required staff on ${dateLabel(leave.date)}.`,
          suggestion: "Arrange backup coverage before approving this leave.",
        });
      }
    }
  }

  for (const employee of activeEmployees) {
    let streak: string[] = [];
    const reportStreak = () => {
      if (streak.length > 6) {
        const firstExcessDay = streak[6];
        issues.push({
          severity: "WARNING",
          code: "LONG_STREAK",
          date: firstExcessDay,
          employeeId: employee.id,
          message: `${employee.name} has worked ${streak.length} consecutive days from ${dateLabel(streak[0])} through ${dateLabel(streak[streak.length - 1])}.`,
          suggestion: "Schedule a non-working day to break the long streak.",
        });
      }
      streak = [];
    };

    for (const date of days) {
      if (entryByEmployeeDate.get(dayEntryKey(employee.id, date))?.status === "WORKING") streak.push(date);
      else reportStreak();
    }
    reportStreak();
  }

  issues.sort((a, b) =>
    severityOrder[a.severity] - severityOrder[b.severity] ||
    compare(a.date ?? "", b.date ?? "") ||
    compare(a.brandName ?? "", b.brandName ?? "") ||
    compare(a.processName ?? "", b.processName ?? "") ||
    compare(a.employeeId ?? "", b.employeeId ?? "") ||
    compare(a.code, b.code),
  );

  const mandatory = issues.filter((issue) => issue.severity === "MANDATORY").length;
  const warning = issues.filter((issue) => issue.severity === "WARNING").length;
  const preference = issues.filter((issue) => issue.severity === "PREFERENCE").length;

  return {
    issues,
    summary: { mandatory, warning, preference, readyToPublish: mandatory === 0 },
  };
}
