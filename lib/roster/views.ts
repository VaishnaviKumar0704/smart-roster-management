import { getDaysInMonth, getWeekday, getRequiredStaff, isProcessOperating, type RuleProcess } from "./rules";

export type ViewEntry = { employeeId: string; date: string; status: "WORKING" | "WEEKLY_OFF" | "HOLIDAY" | "LEAVE" | "COMP_OFF" };
export type ViewHoliday = { date: string; name: string };
export type ViewProcess = RuleProcess & { id: string; name: string; brandId: string; brandName?: string };
export type CoverageCell = { date: string; weekday: ReturnType<typeof getWeekday>; state: "MET" | "SHORT" | "CLOSED"; working: number; required: number };

export function buildCoverageRow(process: ViewProcess, employeeIds: readonly string[], days: readonly string[], entries: readonly ViewEntry[], holidays: ReadonlySet<string>): CoverageCell[] {
  return days.map((date) => {
    const required = getRequiredStaff(process, date, holidays);
    const operating = isProcessOperating(process, date, holidays);
    const working = employeeIds.reduce((count, employeeId) => count + Number(entries.some((entry) => entry.employeeId === employeeId && entry.date === date && entry.status === "WORKING")), 0);
    return { date, weekday: getWeekday(date), state: !operating ? "CLOSED" : working < required ? "SHORT" : "MET", working, required };
  });
}

export type CalendarDay = { date: string; weekday: ReturnType<typeof getWeekday>; status: ViewEntry["status"] | null; holidayName: string | null };
export type EmployeeCalendar = { weeks: (CalendarDay | null)[][]; totals: { workingDays: number; weeklyOffs: number; holidays: number; leaves: number; compOffs: number } };

export function buildEmployeeCalendar(year: number, month: number, employeeId: string, entries: readonly ViewEntry[], holidays: readonly ViewHoliday[]): EmployeeCalendar {
  const holidayByDate = new Map(holidays.map((holiday) => [holiday.date, holiday.name]));
  const entryByDate = new Map(entries.filter((entry) => entry.employeeId === employeeId).map((entry) => [entry.date, entry.status]));
  const days = getDaysInMonth(year, month).map((date): CalendarDay => ({ date, weekday: getWeekday(date), status: entryByDate.get(date) ?? null, holidayName: holidayByDate.get(date) ?? null }));
  const weeks: (CalendarDay | null)[][] = [];
  let week: (CalendarDay | null)[] = [];
  const mondayIndex = (weekday: CalendarDay["weekday"]) => (weekday === "SUN" ? 6 : ["MON", "TUE", "WED", "THU", "FRI", "SAT"].indexOf(weekday));
  if (days.length) week.push(...Array.from({ length: mondayIndex(days[0].weekday) }, () => null));
  for (const day of days) { week.push(day); if (week.length === 7) { weeks.push(week); week = []; } }
  if (week.length) { while (week.length < 7) week.push(null); weeks.push(week); }
  const totals = { workingDays: 0, weeklyOffs: 0, holidays: 0, leaves: 0, compOffs: 0 };
  for (const day of days) {
    if (day.status === "WORKING") totals.workingDays++;
    if (day.status === "WEEKLY_OFF") totals.weeklyOffs++;
    if (day.status === "HOLIDAY") totals.holidays++;
    if (day.status === "LEAVE") totals.leaves++;
    if (day.status === "COMP_OFF") totals.compOffs++;
  }
  return { weeks, totals };
}

export type PodGroupedEmployee = { id: string; name: string; podId: string; podName: string; podLeadId?: string | null; [key: string]: unknown };
export function groupByPod<T extends PodGroupedEmployee>(employees: readonly T[]) {
  const groups = new Map<string, { podId: string; podName: string; leadId: string | null | undefined; members: T[] }>();
  for (const employee of employees) {
    const group = groups.get(employee.podId) ?? { podId: employee.podId, podName: employee.podName, leadId: employee.podLeadId, members: [] };
    group.members.push(employee);
    groups.set(employee.podId, group);
  }
  return [...groups.values()].sort((a, b) => a.podName.localeCompare(b.podName)).map((group) => ({ ...group, members: group.members.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)) }));
}
