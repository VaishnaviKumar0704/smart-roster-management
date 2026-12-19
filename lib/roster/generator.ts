import {
  getDaysInMonth,
  getEmployeeDayBlock,
  getRequiredStaff,
  getWeekday,
  isProcessOperating,
  type RuleLeave,
  type RuleProcess,
} from "./rules";

export type RosterStatus = "WORKING" | "WEEKLY_OFF" | "HOLIDAY" | "LEAVE" | "COMP_OFF";

export type GeneratorAssignment = string | { processId: string };

export type GeneratorEmployee = {
  id: string;
  weeklyOffPreference?: string | null;
  assignments: readonly GeneratorAssignment[];
};

export type GeneratorProcess = RuleProcess & { id: string };

export type LockedRosterEntry = {
  employeeId: string;
  date: string;
  status: RosterStatus;
  locked: true;
};

export type UnresolvedCoverage = {
  processId: string;
  date: string;
  required: number;
  available: number;
  reason: string;
};

export type GenerateRosterInput = {
  employees: readonly GeneratorEmployee[];
  processes: readonly GeneratorProcess[];
  holidays: readonly string[] | ReadonlySet<string>;
  leaves: readonly RuleLeave[];
  year: number;
  month: number;
  lockedEntries?: readonly LockedRosterEntry[];
};

export type GeneratedRosterEntry = {
  employeeId: string;
  date: string;
  status: RosterStatus;
  locked: boolean;
};

export type GenerateRosterResult = {
  entries: GeneratedRosterEntry[];
  unresolved: UnresolvedCoverage[];
};

type MutableEntry = GeneratedRosterEntry;

const compareIds = (left: string, right: string) => left < right ? -1 : left > right ? 1 : 0;
const entryKey = (employeeId: string, date: string) => `${employeeId}\u0000${date}`;

function processIdFromAssignment(assignment: GeneratorAssignment) {
  return typeof assignment === "string" ? assignment : assignment.processId;
}

function weekSegments(days: readonly string[]) {
  const segments: string[][] = [];
  for (const date of days) {
    if (segments.length === 0 || getWeekday(date) === "MON") segments.push([]);
    segments[segments.length - 1].push(date);
  }
  return segments;
}

function missingStaffReason(
  date: string,
  required: number,
  available: number,
  assignedEmployeeIds: readonly string[],
  entriesByKey: ReadonlyMap<string, MutableEntry>,
): string {
  if (assignedEmployeeIds.length === 0) {
    return `Only ${available} of ${required} required staff available: no employees are assigned to this process.`;
  }

  if (available === 0 && assignedEmployeeIds.length === 1) {
    const assignee = assignedEmployeeIds[0];
    const status = entriesByKey.get(entryKey(assignee, date))?.status;
    const cause = status === "WEEKLY_OFF"
      ? "sole assignee is on weekly off"
      : status === "LEAVE"
        ? "sole assignee is on approved leave"
        : status === "COMP_OFF"
          ? "sole assignee is on approved comp-off"
          : status === "HOLIDAY"
            ? "sole assignee is marked holiday"
            : "sole assignee is unavailable";
    return `Only ${available} of ${required} required staff available: ${cause}.`;
  }

  const unavailableStatuses = new Set<string>();
  for (const employeeId of assignedEmployeeIds) {
    const status = entriesByKey.get(entryKey(employeeId, date))?.status;
    if (status && status !== "WORKING") unavailableStatuses.add(status.toLowerCase().replaceAll("_", " "));
  }
  const causes = [...unavailableStatuses].sort().join(", ");
  const shortage = required - available;
  const detail = causes
    ? `${unavailableStatuses.size ? causes : "assigned employees are unavailable"} leave a shortfall of ${shortage}.`
    : `current assignments leave a shortfall of ${shortage}.`;
  return `Only ${available} of ${required} required staff available: ${detail}`;
}

export function generateRoster(input: GenerateRosterInput): GenerateRosterResult {
  const days = getDaysInMonth(input.year, input.month);
  const monthDates = new Set(days);
  const holidaySet = new Set(input.holidays);
  const processes = [...input.processes].sort((a, b) => compareIds(a.id, b.id));
  const processesById = new Map(processes.map((process) => [process.id, process]));
  const employees = [...input.employees].sort((a, b) => compareIds(a.id, b.id));
  const employeeProcessIds = new Map<string, string[]>();
  const processEmployeeIds = new Map<string, string[]>();

  for (const process of processes) processEmployeeIds.set(process.id, []);
  for (const employee of employees) {
    const processIds = [...new Set(employee.assignments.map(processIdFromAssignment))]
      .filter((processId) => processesById.has(processId))
      .sort(compareIds);
    employeeProcessIds.set(employee.id, processIds);
    for (const processId of processIds) {
      processEmployeeIds.get(processId)?.push(employee.id);
    }
  }

  for (const assignedEmployees of processEmployeeIds.values()) assignedEmployees.sort(compareIds);

  const entriesByKey = new Map<string, MutableEntry>();
  for (const lockedEntry of input.lockedEntries ?? []) {
    if (!monthDates.has(lockedEntry.date)) continue;
    const key = entryKey(lockedEntry.employeeId, lockedEntry.date);
    if (!entriesByKey.has(key)) entriesByKey.set(key, { ...lockedEntry, locked: true });
  }

  for (const employee of employees) {
    const assignedProcesses = (employeeProcessIds.get(employee.id) ?? [])
      .map((processId) => processesById.get(processId))
      .filter((process): process is GeneratorProcess => process !== undefined);

    for (const date of days) {
      const key = entryKey(employee.id, date);
      if (entriesByKey.has(key)) continue;

      const block = getEmployeeDayBlock(employee.id, date, input.leaves);
      if (block) {
        entriesByKey.set(key, { employeeId: employee.id, date, status: block.type, locked: false });
        continue;
      }

      const hasOperatingProcess = assignedProcesses.some((process) =>
        isProcessOperating(process, date, holidaySet),
      );
      if (!hasOperatingProcess) {
        entriesByKey.set(key, {
          employeeId: employee.id,
          date,
          status: holidaySet.has(date) ? "HOLIDAY" : "WEEKLY_OFF",
          locked: false,
        });
      } else {
        entriesByKey.set(key, { employeeId: employee.id, date, status: "WORKING", locked: false });
      }
    }
  }

  const constrainedEmployees = employees.map((employee) => {
    const single365Processes = (employeeProcessIds.get(employee.id) ?? []).filter((processId) => {
      const process = processesById.get(processId);
      return process?.operatingRule === "ALL_365" && processEmployeeIds.get(processId)?.length === 1;
    }).length;
    return { employee, single365Processes };
  }).sort((left, right) =>
    right.single365Processes - left.single365Processes || compareIds(left.employee.id, right.employee.id),
  );

  for (const { employee } of constrainedEmployees) {
    const processIds = employeeProcessIds.get(employee.id) ?? [];
    for (const segment of weekSegments(days)) {
      if (segment.length < 5) continue;
      if (segment.some((date) => entriesByKey.get(entryKey(employee.id, date))?.status === "WEEKLY_OFF")) continue;

      const candidates = segment.filter((date) => entriesByKey.get(entryKey(employee.id, date))?.status === "WORKING");
      let bestDate: string | undefined;
      let bestScore = Number.POSITIVE_INFINITY;

      for (const date of candidates) {
        let score = 0;
        const weekday = getWeekday(date);
        const preference = employee.weeklyOffPreference?.toUpperCase();
        if (!preference || preference !== weekday) score += 10;

        for (const processId of processIds) {
          const process = processesById.get(processId);
          if (!process || !isProcessOperating(process, date, holidaySet)) continue;

          const required = getRequiredStaff(process, date, holidaySet);
          const assignedEmployeeIds = processEmployeeIds.get(processId) ?? [];
          const workingBefore = assignedEmployeeIds.reduce((count, employeeId) =>
            count + (entriesByKey.get(entryKey(employeeId, date))?.status === "WORKING" ? 1 : 0), 0,
          );
          const gapBefore = Math.max(0, required - workingBefore);
          const gapAfter = Math.max(0, required - (workingBefore - 1));
          score += (gapAfter - gapBefore) * 1000;

          score += assignedEmployeeIds.reduce((count, employeeId) => {
            if (employeeId === employee.id) return count;
            const status = entriesByKey.get(entryKey(employeeId, date))?.status;
            return count + (status && status !== "WORKING" ? 1 : 0);
          }, 0);
        }

        if (score < bestScore || (score === bestScore && (!bestDate || date < bestDate))) {
          bestScore = score;
          bestDate = date;
        }
      }

      if (bestDate) {
        entriesByKey.set(entryKey(employee.id, bestDate), {
          employeeId: employee.id,
          date: bestDate,
          status: "WEEKLY_OFF",
          locked: false,
        });
      }
    }
  }

  const unresolved: UnresolvedCoverage[] = [];
  for (const process of processes) {
    const assignedEmployeeIds = processEmployeeIds.get(process.id) ?? [];
    for (const date of days) {
      if (!isProcessOperating(process, date, holidaySet)) continue;
      const required = getRequiredStaff(process, date, holidaySet);
      const available = assignedEmployeeIds.reduce((count, employeeId) =>
        count + (entriesByKey.get(entryKey(employeeId, date))?.status === "WORKING" ? 1 : 0), 0,
      );
      if (available < required) {
        unresolved.push({
          processId: process.id,
          date,
          required,
          available,
          reason: missingStaffReason(date, required, available, assignedEmployeeIds, entriesByKey),
        });
      }
    }
  }

  const entries = [...entriesByKey.values()].sort((left, right) =>
    compareIds(left.date, right.date) || compareIds(left.employeeId, right.employeeId),
  );
  return { entries, unresolved };
}
