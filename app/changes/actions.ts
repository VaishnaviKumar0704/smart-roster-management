"use server";

import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import { getDaysInMonth } from "@/lib/roster/rules";
import { diffIssues } from "@/lib/roster/issue-diff";
import { summarizeImpact, type ImpactEntry } from "@/lib/roster/change-impact";
import { validateRoster, type ValidateRosterInput } from "@/lib/roster/validator";

type ChangeRequest = { employeeId: string; fromDate: string; toDate: string; type: "LEAVE" | "COMP_OFF" };
const dateOnly = (date: Date) => date.toISOString().slice(0, 10);
const utcDate = (value: string) => new Date(`${value}T00:00:00.000Z`);

function validatedRange(change: ChangeRequest) {
  if (!change || !change.employeeId || !["LEAVE", "COMP_OFF"].includes(change.type) || !/^\d{4}-\d{2}-\d{2}$/.test(change.fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(change.toDate)) throw new Error("Enter a valid employee and date range.");
  const validDates = new Set(getDaysInMonth(Number(change.fromDate.slice(0, 4)), Number(change.fromDate.slice(5, 7))));
  if (change.fromDate.slice(0, 7) !== change.toDate.slice(0, 7) || !validDates.has(change.fromDate) || !validDates.has(change.toDate) || change.fromDate > change.toDate) throw new Error("Choose a date range within one month.");
  return { year: Number(change.fromDate.slice(0, 4)), month: Number(change.fromDate.slice(5, 7)), dates: [...validDates].filter((date) => date >= change.fromDate && date <= change.toDate) };
}

async function loadChangeData(change: ChangeRequest) {
  const range = validatedRange(change);
  const start = utcDate(`${String(range.year).padStart(4, "0")}-${String(range.month).padStart(2, "0")}-01`);
  const endMonth = range.month === 12 ? `${String(range.year + 1).padStart(4, "0")}-01-01` : `${String(range.year).padStart(4, "0")}-${String(range.month + 1).padStart(2, "0")}-01`;
  const end = utcDate(endMonth);
  const [employees, assignments, processes, holidays, leaves, savedEntries] = await Promise.all([
    prisma.employee.findMany({ select: { id: true, name: true, podId: true, weeklyOffPreference: true, active: true } }),
    prisma.assignment.findMany({ select: { employeeId: true, processId: true } }),
    prisma.process.findMany({ include: { brand: { select: { name: true } } } }),
    prisma.holiday.findMany({ where: { date: { gte: start, lt: end } }, select: { date: true, name: true } }),
    prisma.leave.findMany({ where: { date: { gte: start, lt: end } }, select: { id: true, employeeId: true, date: true, type: true, status: true } }),
    prisma.rosterEntry.findMany({ where: { date: { gte: start, lt: end } }, select: { employeeId: true, date: true, status: true } }),
  ]);
  const employee = employees.find((item) => item.id === change.employeeId && item.active);
  if (!employee) throw new Error("Choose an active employee.");
  const entries: ImpactEntry[] = savedEntries.map((item) => ({ employeeId: item.employeeId, date: dateOnly(item.date), status: item.status }));
  const input: ValidateRosterInput = {
    year: range.year, month: range.month, employees, assignments,
    processes: processes.map((item) => ({ id: item.id, name: item.name, brandId: item.brandId, brandName: item.brand.name, operatingRule: item.operatingRule, minStaffPerDay: item.minStaffPerDay, minStaffOverrides: item.minStaffOverrides })),
    holidays: holidays.map((item) => dateOnly(item.date)),
    leaves: leaves.map((item) => ({ employeeId: item.employeeId, date: dateOnly(item.date), type: item.type, status: item.status })),
    entries,
  };
  const skippedDates = new Set(entries.filter((item) => item.employeeId === change.employeeId && (item.status === "LEAVE" || item.status === "COMP_OFF")).map((item) => item.date));
  const dates = range.dates.filter((date) => !skippedDates.has(date));
  const afterEntries = entries.filter((item) => !(item.employeeId === change.employeeId && dates.includes(item.date)));
  afterEntries.push(...dates.map((date) => ({ employeeId: change.employeeId, date, status: change.type as "LEAVE" | "COMP_OFF" })));
  const before = validateRoster(input);
  const after = validateRoster({ ...input, entries: afterEntries });
  const employeeProcessIds = new Set(assignments.filter((item) => item.employeeId === employee.id).map((item) => item.processId));
  const impactProcesses = processes.filter((item) => employeeProcessIds.has(item.id)).map((item) => ({ id: item.id, name: item.name, brandName: item.brand.name, operatingRule: item.operatingRule, minStaffPerDay: item.minStaffPerDay, minStaffOverrides: item.minStaffOverrides, employeeIds: assignments.filter((assignment) => assignment.processId === item.id && employees.some((member) => member.id === assignment.employeeId && member.active)).map((assignment) => assignment.employeeId) }));
  const impact = summarizeImpact({ year: range.year, month: range.month, fromDate: change.fromDate, toDate: change.toDate, employeePodId: employee.podId, processes: impactProcesses, beforeEntries: entries, afterEntries, holidays: new Set(input.holidays), coverageIssues: after.issues, dates });
  return { ...range, employee, leaves, entries, afterEntries, before, after, impact, dates, skipped: range.dates.length - dates.length };
}

export async function previewChange(change: ChangeRequest) {
  const data = await loadChangeData(change);
  return { ...diffIssues(data.before.issues, data.after.issues), processDays: data.impact.processDays, verdicts: data.impact.verdicts, skipped: data.skipped };
}

export async function applyChange(change: ChangeRequest) {
  const data = await loadChangeData(change);
  await prisma.$transaction(async (tx) => {
    for (const date of data.dates) {
      const existingLeave = await tx.leave.findFirst({ where: { employeeId: change.employeeId, date: utcDate(date) }, orderBy: { id: "asc" } });
      if (existingLeave) await tx.leave.update({ where: { id: existingLeave.id }, data: { type: change.type === "COMP_OFF" ? "COMP_OFF" : "PLANNED_LEAVE", status: "APPROVED" } });
      else await tx.leave.create({ data: { employeeId: change.employeeId, date: utcDate(date), type: change.type === "COMP_OFF" ? "COMP_OFF" : "PLANNED_LEAVE", status: "APPROVED" } });
      await tx.rosterEntry.upsert({ where: { employeeId_date: { employeeId: change.employeeId, date: utcDate(date) } }, create: { employeeId: change.employeeId, date: utcDate(date), status: change.type, locked: true }, update: { status: change.type, locked: true } });
    }
  });
  revalidatePath("/roster"); revalidatePath("/validation"); revalidatePath("/changes");
  return { ok: true, applied: data.dates.length, skipped: data.skipped };
}
