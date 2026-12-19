"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma, type LeaveStatus, type LeaveType, type OperatingRule } from "@/app/generated/prisma/client";
import prisma from "@/lib/prisma";

const weekdays = new Set(["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]);
const operatingRules = new Set(["ALL_365", "DAILY_EXCEPT_HOLIDAYS", "MON_SAT_EXCEPT_HOLIDAYS"]);
const processNames = new Set(["CS", "ACC", "NDR", "Retention"]);
const leaveTypes = new Set(["PLANNED_LEAVE", "COMP_OFF"]);
const leaveStatuses = new Set(["APPROVED", "PENDING"]);

function field(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function fail(path: string, message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);
}

function success(path: string, message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}notice=${encodeURIComponent(message)}`);
}

function databaseMessage(error: unknown) {
  const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
  if (code === "P2002") return "That value is already in use. Check for a duplicate name, email, date, or assignment.";
  if (code === "P2003") return "This record is still linked to other data. Remove or reassign those links first.";
  if (code === "P2025") return "This record no longer exists. Refresh the page and try again.";
  return "The change could not be saved. Please review the form and try again.";
}

function revalidate(...paths: string[]) {
  for (const path of new Set(["/", ...paths])) revalidatePath(path);
}

function parseDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value ? null : parsed;
}

export async function createEmployee(formData: FormData) {
  const name = field(formData, "name");
  const email = field(formData, "email").toLowerCase();
  const podId = field(formData, "podId");
  const weeklyOffPreference = field(formData, "weeklyOffPreference");
  if (name.length < 2) fail("/employees", "Enter an employee name with at least two characters.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("/employees", "Enter a valid email address.");
  if (!podId || !(await prisma.pod.findUnique({ where: { id: podId }, select: { id: true } }))) fail("/employees", "Choose an existing pod.");
  if (weeklyOffPreference && !weekdays.has(weeklyOffPreference)) fail("/employees", "Choose a valid weekly-off day.");
  try {
    await prisma.employee.create({ data: { name, email, podId, weeklyOffPreference: weeklyOffPreference || null } });
  } catch (error) {
    fail("/employees", databaseMessage(error));
  }
  revalidate("/employees", "/assignments", "/calendar");
  success("/employees", "Employee added.");
}

export async function updateEmployee(id: string, formData: FormData) {
  const name = field(formData, "name");
  const email = field(formData, "email").toLowerCase();
  const podId = field(formData, "podId");
  const weeklyOffPreference = field(formData, "weeklyOffPreference");
  if (name.length < 2) fail("/employees", "Enter an employee name with at least two characters.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("/employees", "Enter a valid email address.");
  if (!podId || !(await prisma.pod.findUnique({ where: { id: podId }, select: { id: true } }))) fail("/employees", "Choose an existing pod.");
  if (weeklyOffPreference && !weekdays.has(weeklyOffPreference)) fail("/employees", "Choose a valid weekly-off day.");
  try {
    await prisma.employee.update({
      where: { id },
      data: { name, email, podId, weeklyOffPreference: weeklyOffPreference || null, active: field(formData, "active") === "on" },
    });
  } catch (error) {
    fail("/employees", databaseMessage(error));
  }
  revalidate("/employees", "/assignments", "/calendar");
  success("/employees", "Employee updated.");
}

export async function deleteEmployee(id: string) {
  const ledPod = await prisma.pod.findFirst({ where: { leadId: id }, select: { name: true } });
  if (ledPod) fail("/employees", `Choose a new lead for ${ledPod.name} before deleting this employee.`);
  try {
    await prisma.employee.delete({ where: { id } });
  } catch (error) {
    fail("/employees", databaseMessage(error));
  }
  revalidate("/employees", "/assignments", "/calendar");
  success("/employees", "Employee deleted.");
}

export async function createPod(formData: FormData) {
  const name = field(formData, "name");
  if (name.length < 2) fail("/employees", "Enter a pod name with at least two characters.");
  try {
    await prisma.pod.create({ data: { name } });
  } catch (error) {
    fail("/employees", databaseMessage(error));
  }
  revalidate("/employees");
  success("/employees", "Pod added. Add employees, then choose its lead.");
}

export async function updatePod(id: string, formData: FormData) {
  const name = field(formData, "name");
  if (name.length < 2) fail("/employees", "Enter a pod name with at least two characters.");
  try {
    await prisma.pod.update({ where: { id }, data: { name } });
  } catch (error) {
    fail("/employees", databaseMessage(error));
  }
  revalidate("/employees");
  success("/employees", "Pod renamed.");
}

export async function updatePodLead(id: string, formData: FormData) {
  const leadId = field(formData, "leadId");
  if (leadId) {
    const employee = await prisma.employee.findFirst({ where: { id: leadId, podId: id }, select: { id: true } });
    if (!employee) fail("/employees", "A pod lead must be an employee in that pod.");
  }
  try {
    await prisma.pod.update({ where: { id }, data: { leadId: leadId || null } });
  } catch (error) {
    fail("/employees", databaseMessage(error));
  }
  revalidate("/employees");
  success("/employees", leadId ? "Pod lead updated." : "Pod lead cleared.");
}

export async function deletePod(id: string) {
  const [pod, memberCount] = await Promise.all([
    prisma.pod.findUnique({ where: { id }, select: { name: true } }),
    prisma.employee.count({ where: { podId: id } }),
  ]);
  if (memberCount > 0) fail("/employees", `Move or delete the ${memberCount} employee${memberCount === 1 ? "" : "s"} in ${pod?.name ?? "this pod"} before deleting it.`);
  try {
    await prisma.pod.delete({ where: { id } });
  } catch (error) {
    fail("/employees", databaseMessage(error));
  }
  revalidate("/employees");
  success("/employees", "Pod deleted.");
}

export async function createBrand(formData: FormData) {
  const name = field(formData, "name");
  if (name.length < 2) fail("/brands", "Enter a brand name with at least two characters.");
  try {
    await prisma.brand.create({ data: { name } });
  } catch (error) {
    fail("/brands", databaseMessage(error));
  }
  revalidate("/brands", "/assignments");
  success("/brands", "Brand added.");
}

export async function updateBrand(id: string, formData: FormData) {
  const name = field(formData, "name");
  if (name.length < 2) fail("/brands", "Enter a brand name with at least two characters.");
  try {
    await prisma.brand.update({ where: { id }, data: { name } });
  } catch (error) {
    fail("/brands", databaseMessage(error));
  }
  revalidate("/brands", "/assignments");
  success("/brands", "Brand updated.");
}

export async function deleteBrand(id: string) {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.assignment.deleteMany({ where: { process: { brandId: id } } });
      await tx.process.deleteMany({ where: { brandId: id } });
      await tx.brand.delete({ where: { id } });
    });
  } catch (error) {
    fail("/brands", databaseMessage(error));
  }
  revalidate("/brands", "/assignments");
  success("/brands", "Brand and its processes deleted.");
}

export async function createProcess(brandId: string, formData: FormData) {
  const name = field(formData, "name");
  const operatingRule = field(formData, "operatingRule");
  const minStaffPerDay = Number(field(formData, "minStaffPerDay"));
  const overrideText = field(formData, "minStaffOverrides");
  if (!processNames.has(name)) fail("/brands", "Choose CS, ACC, NDR, or Retention for the process name.");
  if (!operatingRules.has(operatingRule)) fail("/brands", "Choose a valid operating rule.");
  if (!Number.isInteger(minStaffPerDay) || minStaffPerDay < 1 || minStaffPerDay > 100) fail("/brands", "Minimum staff must be a whole number from 1 to 100.");
  let minStaffOverrides: Prisma.InputJsonValue | undefined;
  if (overrideText) {
    try {
      const parsed: unknown = JSON.parse(overrideText);
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error();
      minStaffOverrides = parsed as Prisma.InputJsonValue;
    } catch {
      fail("/brands", "Minimum-staff overrides must be a valid JSON object.");
    }
  }
  try {
    await prisma.process.create({ data: { brandId, name, operatingRule: operatingRule as OperatingRule, minStaffPerDay, minStaffOverrides } });
  } catch (error) {
    fail("/brands", databaseMessage(error));
  }
  revalidate("/brands", "/assignments");
  success("/brands", "Process added.");
}

export async function updateProcess(id: string, formData: FormData) {
  const name = field(formData, "name");
  const operatingRule = field(formData, "operatingRule");
  const minStaffPerDay = Number(field(formData, "minStaffPerDay"));
  const overrideText = field(formData, "minStaffOverrides");
  if (!processNames.has(name)) fail("/brands", "Choose CS, ACC, NDR, or Retention for the process name.");
  if (!operatingRules.has(operatingRule)) fail("/brands", "Choose a valid operating rule.");
  if (!Number.isInteger(minStaffPerDay) || minStaffPerDay < 1 || minStaffPerDay > 100) fail("/brands", "Minimum staff must be a whole number from 1 to 100.");
  let minStaffOverrides: Prisma.InputJsonValue | null = null;
  if (overrideText) {
    try {
      const parsed: unknown = JSON.parse(overrideText);
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error();
      minStaffOverrides = parsed as Prisma.InputJsonValue;
    } catch {
      fail("/brands", "Minimum-staff overrides must be a valid JSON object.");
    }
  }
  try {
    await prisma.process.update({ where: { id }, data: { name, operatingRule: operatingRule as OperatingRule, minStaffPerDay, minStaffOverrides: minStaffOverrides ?? Prisma.DbNull } });
  } catch (error) {
    fail("/brands", databaseMessage(error));
  }
  revalidate("/brands", "/assignments");
  success("/brands", "Process updated.");
}

export async function deleteProcess(id: string) {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.assignment.deleteMany({ where: { processId: id } });
      await tx.process.delete({ where: { id } });
    });
  } catch (error) {
    fail("/brands", databaseMessage(error));
  }
  revalidate("/brands", "/assignments");
  success("/brands", "Process deleted.");
}

export async function addAssignment(formData: FormData) {
  const employeeId = field(formData, "employeeId");
  const processId = field(formData, "processId");
  const brandId = field(formData, "brandId");
  if (!employeeId || !processId || !brandId) fail(`/assignments?brandId=${encodeURIComponent(brandId)}`, "Choose a process and employee.");
  const targetPath = `/assignments?brandId=${encodeURIComponent(brandId)}`;
  const process = await prisma.process.findFirst({ where: { id: processId, brandId }, select: { id: true } });
  if (!process) fail(targetPath, "Choose a process from the selected brand.");
  try {
    await prisma.assignment.create({ data: { employeeId, processId } });
  } catch (error) {
    fail(targetPath, databaseMessage(error));
  }
  revalidate("/assignments", "/brands", "/");
  success(targetPath, "Employee assigned.");
}

export async function removeAssignment(id: string, brandId: string) {
  try {
    await prisma.assignment.delete({ where: { id } });
  } catch (error) {
    fail(`/assignments?brandId=${encodeURIComponent(brandId)}`, databaseMessage(error));
  }
  revalidate("/assignments", "/brands", "/");
  success(`/assignments?brandId=${encodeURIComponent(brandId)}`, "Assignment removed.");
}

export async function createHoliday(formData: FormData) {
  const name = field(formData, "name");
  const holidayDate = parseDate(field(formData, "date"));
  if (name.length < 2) fail("/calendar", "Enter a holiday name.");
  if (!holidayDate) fail("/calendar", "Choose a valid holiday date.");
  try {
    await prisma.holiday.create({ data: { name, date: holidayDate } });
  } catch (error) {
    fail("/calendar", databaseMessage(error));
  }
  revalidate("/calendar", "/");
  success("/calendar", "Holiday added.");
}

export async function deleteHoliday(id: string) {
  try {
    await prisma.holiday.delete({ where: { id } });
  } catch (error) {
    fail("/calendar", databaseMessage(error));
  }
  revalidate("/calendar", "/");
  success("/calendar", "Holiday deleted.");
}

export async function createLeave(formData: FormData) {
  const employeeId = field(formData, "employeeId");
  const leaveDate = parseDate(field(formData, "date"));
  const type = field(formData, "type");
  const status = field(formData, "status");
  if (!employeeId) fail("/calendar", "Choose an employee.");
  if (!leaveDate) fail("/calendar", "Choose a valid leave date.");
  if (!leaveTypes.has(type)) fail("/calendar", "Choose planned leave or comp-off.");
  if (!leaveStatuses.has(status)) fail("/calendar", "Choose approved or pending status.");
  try {
    await prisma.leave.create({ data: { employeeId, date: leaveDate, type: type as LeaveType, status: status as LeaveStatus } });
  } catch (error) {
    fail("/calendar", databaseMessage(error));
  }
  revalidate("/calendar");
  success("/calendar", "Leave entry added.");
}

export async function updateLeaveStatus(id: string, formData: FormData) {
  const status = field(formData, "status");
  if (!leaveStatuses.has(status)) fail("/calendar", "Choose approved or pending status.");
  try {
    await prisma.leave.update({ where: { id }, data: { status: status as LeaveStatus } });
  } catch (error) {
    fail("/calendar", databaseMessage(error));
  }
  revalidate("/calendar");
  success("/calendar", "Leave status updated.");
}

export async function deleteLeave(id: string) {
  try {
    await prisma.leave.delete({ where: { id } });
  } catch (error) {
    fail("/calendar", databaseMessage(error));
  }
  revalidate("/calendar");
  success("/calendar", "Leave entry deleted.");
}
