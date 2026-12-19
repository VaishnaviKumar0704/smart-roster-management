"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { generateRoster } from "@/lib/roster/generator";
import { validateRoster, type ValidationIssue } from "@/lib/roster/validator";
import { diffIssues } from "@/lib/roster/issue-diff";

function utcDate(year: number, monthIndex: number, day: number) {
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, monthIndex, day);
  return date;
}

function monthValue(formData: FormData) {
  const value = String(formData.get("month") ?? "").trim();
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 1 || year > 9999 || month < 1 || month > 12) return null;
  return { value, year, month };
}

export async function generateRosterAction(formData: FormData) {
  const selectedMonth = monthValue(formData);
  if (!selectedMonth) {
    redirect(`/roster?error=${encodeURIComponent("Choose a valid month to generate the roster.")}`);
  }

  const { year, month, value } = selectedMonth;
  const start = utcDate(year, month - 1, 1);
  const end = utcDate(year, month, 1);

  let summary: { created: number; gaps: number };
  try {
    summary = await prisma.$transaction(async (tx) => {
      const [employees, processes, holidays, leaves, lockedEntries] = await Promise.all([
        tx.employee.findMany({
          where: { active: true },
          include: { assignments: { select: { processId: true } } },
          orderBy: { id: "asc" },
        }),
        tx.process.findMany({ orderBy: { id: "asc" } }),
        tx.holiday.findMany({ where: { date: { gte: start, lt: end } }, select: { date: true } }),
        tx.leave.findMany({ where: { date: { gte: start, lt: end } }, select: { employeeId: true, date: true, type: true, status: true } }),
        tx.rosterEntry.findMany({ where: { date: { gte: start, lt: end }, locked: true }, select: { employeeId: true, date: true, status: true, locked: true } }),
      ]);

      const result = generateRoster({
        employees: employees.map((employee) => ({
          id: employee.id,
          weeklyOffPreference: employee.weeklyOffPreference,
          assignments: employee.assignments.map((assignment) => assignment.processId),
        })),
        processes: processes.map((process) => ({
          id: process.id,
          operatingRule: process.operatingRule,
          minStaffPerDay: process.minStaffPerDay,
          minStaffOverrides: process.minStaffOverrides,
        })),
        holidays: holidays.map((holiday) => holiday.date.toISOString().slice(0, 10)),
        leaves: leaves.map((leave) => ({
          employeeId: leave.employeeId,
          date: leave.date.toISOString().slice(0, 10),
          type: leave.type,
          status: leave.status,
        })),
        year,
        month,
        lockedEntries: lockedEntries.map((entry) => ({
          employeeId: entry.employeeId,
          date: entry.date.toISOString().slice(0, 10),
          status: entry.status,
          locked: true as const,
        })),
      });

      await tx.rosterEntry.deleteMany({ where: { date: { gte: start, lt: end }, locked: false } });
      const rowsToCreate = result.entries.filter((entry) => !entry.locked);
      if (rowsToCreate.length > 0) {
        await tx.rosterEntry.createMany({
          data: rowsToCreate.map((entry) => ({
            employeeId: entry.employeeId,
            date: utcDate(year, month - 1, Number(entry.date.slice(-2))),
            status: entry.status,
            locked: false,
          })),
        });
      }

      return { created: rowsToCreate.length, gaps: result.unresolved.length };
    }, { timeout: 60_000 });
  } catch {
    redirect(`/roster?month=${value}&error=${encodeURIComponent("Roster generation failed. Check employee assignments and try again.")}`);
  }

  revalidatePath("/roster");
  redirect(`/roster?month=${value}&generated=1&created=${summary.created}&gaps=${summary.gaps}`);
}

type EntryStatus = "WORKING" | "WEEKLY_OFF" | "HOLIDAY" | "LEAVE" | "COMP_OFF";
type EntryChange = { employeeId: string; date: string; newStatus: EntryStatus; month: string };
const validStatuses = new Set<EntryStatus>(["WORKING", "WEEKLY_OFF", "HOLIDAY", "LEAVE", "COMP_OFF"]);

async function monthValidationData(month: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) throw new Error("Choose a valid month.");
  const year = Number(match[1]); const monthNumber = Number(match[2]);
  if (year < 1 || year > 9999 || monthNumber < 1 || monthNumber > 12) throw new Error("Choose a valid month.");
  const start = utcDate(year, monthNumber - 1, 1); const end = utcDate(year, monthNumber, 1);
  const [employees, processes, holidays, leaves, entries] = await Promise.all([
    prisma.employee.findMany({ include: { assignments: { select: { processId: true } } } }),
    prisma.process.findMany({ include: { brand: { select: { name: true } } } }),
    prisma.holiday.findMany({ where: { date: { gte: start, lt: end } }, select: { date: true } }),
    prisma.leave.findMany({ where: { date: { gte: start, lt: end } }, select: { employeeId: true, date: true, type: true, status: true } }),
    prisma.rosterEntry.findMany({ where: { date: { gte: start, lt: end } }, select: { employeeId: true, date: true, status: true } }),
  ]);
  const dateOnly = (date: Date | string) => typeof date === "string" ? date : date.toISOString().slice(0, 10);
  const input = {
    year, month: monthNumber,
    employees: employees.map((item) => ({ id: item.id, name: item.name, podId: item.podId, weeklyOffPreference: item.weeklyOffPreference, active: item.active })),
    assignments: employees.flatMap((item) => item.assignments.map((assignment) => ({ employeeId: item.id, processId: assignment.processId }))),
    processes: processes.map((item) => ({ id: item.id, name: item.name, brandId: item.brandId, brandName: item.brand.name, operatingRule: item.operatingRule, minStaffPerDay: item.minStaffPerDay, minStaffOverrides: item.minStaffOverrides })),
    holidays: holidays.map((item) => dateOnly(item.date)),
    leaves: leaves.map((item) => ({ employeeId: item.employeeId, date: dateOnly(item.date), type: item.type, status: item.status })),
    entries: entries.map((item) => ({ employeeId: item.employeeId, date: dateOnly(item.date), status: item.status })),
  };
  return { ...input, dateOnly, entries, holidays, year, monthNumber };
}

function validateChange(input: Awaited<ReturnType<typeof monthValidationData>>, entries: typeof input.entries): ValidationIssue[] {
  return validateRoster({ ...input, month: input.monthNumber, holidays: input.holidays.map((item) => input.dateOnly(item.date)), leaves: input.leaves.map((item) => ({ ...item, date: input.dateOnly(item.date) })), entries: entries.map((item) => ({ employeeId: item.employeeId, date: input.dateOnly(item.date), status: item.status })) }).issues;
}

export async function previewEntryChange(change: EntryChange) {
  if (!change || !validStatuses.has(change.newStatus) || !/^\d{4}-\d{2}-\d{2}$/.test(change.date) || change.date.slice(0, 7) !== change.month) throw new Error("Invalid roster change.");
  const data = await monthValidationData(change.month);
  const employee = data.employees.find((item) => item.id === change.employeeId && item.active);
  if (!employee) throw new Error("Choose an active employee.");
  const holidaySet = new Set(data.holidays.map((item) => data.dateOnly(item.date)));
  if (change.newStatus === "HOLIDAY" && !holidaySet.has(change.date)) throw new Error("Holiday status can only be used on a public holiday.");
  const beforeIssues = validateChange(data, data.entries);
  const nextEntries = data.entries.filter((item) => !(item.employeeId === change.employeeId && data.dateOnly(item.date) === change.date));
  nextEntries.push({ employeeId: change.employeeId, date: utcDate(data.year, data.monthNumber - 1, Number(change.date.slice(-2))), status: change.newStatus });
  const afterIssues = validateChange(data, nextEntries);
  const diff = diffIssues(beforeIssues, afterIssues);
  return { ...diff, mandatoryBefore: beforeIssues.filter((issue) => issue.severity === "MANDATORY").length, mandatoryAfter: afterIssues.filter((issue) => issue.severity === "MANDATORY").length };
}

export async function saveEntryChange(change: EntryChange) {
  if (!change || !validStatuses.has(change.newStatus) || !/^\d{4}-\d{2}-\d{2}$/.test(change.date) || change.date.slice(0, 7) !== change.month) throw new Error("Invalid roster change.");
  const data = await monthValidationData(change.month);
  if (!data.employees.some((item) => item.id === change.employeeId && item.active)) throw new Error("Choose an active employee.");
  if (change.newStatus === "HOLIDAY" && !data.holidays.some((item) => data.dateOnly(item.date) === change.date)) throw new Error("Holiday status can only be used on a public holiday.");
  await prisma.rosterEntry.upsert({ where: { employeeId_date: { employeeId: change.employeeId, date: utcDate(data.year, data.monthNumber - 1, Number(change.date.slice(-2))) } }, create: { employeeId: change.employeeId, date: utcDate(data.year, data.monthNumber - 1, Number(change.date.slice(-2))), status: change.newStatus, locked: true }, update: { status: change.newStatus, locked: true } });
  revalidatePath("/roster"); revalidatePath("/validation");
  return { ok: true };
}

export async function unlockEntry(employeeId: string, date: string, month: string) {
  if (!employeeId || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.slice(0, 7) !== month) throw new Error("Invalid roster entry.");
  const data = await monthValidationData(month);
  await prisma.rosterEntry.updateMany({ where: { employeeId, date: utcDate(data.year, data.monthNumber - 1, Number(date.slice(-2))) }, data: { locked: false } });
  revalidatePath("/roster"); revalidatePath("/validation");
  return { ok: true };
}
