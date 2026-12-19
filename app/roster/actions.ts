"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { generateRoster } from "@/lib/roster/generator";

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
