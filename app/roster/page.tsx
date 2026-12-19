import { connection } from "next/server";
import { generateRosterAction } from "@/app/roster/actions";
import { Badge, Card, CardHeading, EmptyState, Feedback, PageHeader, TableWrap } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import prisma from "@/lib/prisma";
import { generateRoster, type RosterStatus } from "@/lib/roster/generator";
import { getDaysInMonth, getWeekday } from "@/lib/roster/rules";

type SearchParams = Promise<{
  month?: string | string[];
  generated?: string | string[];
  created?: string | string[];
  gaps?: string | string[];
  error?: string | string[];
}>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function selectedMonth(value: string | undefined) {
  const match = /^(\d{4})-(\d{2})$/.exec(value ?? "");
  if (!match) return { year: 2027, month: 1, value: "2027-01" };
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 1 || year > 9999 || month < 1 || month > 12) return { year: 2027, month: 1, value: "2027-01" };
  return { year, month, value: `${match[1]}-${match[2]}` };
}

function monthStart(year: number, monthIndex: number) {
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, monthIndex, 1);
  return date;
}

function dateOnly(date: Date) {
  return date.toISOString().slice(0, 10);
}

function monthLabel(year: number, month: number) {
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(monthStart(year, month - 1));
}

const statusCode: Record<RosterStatus, string> = {
  WORKING: "W",
  WEEKLY_OFF: "O",
  HOLIDAY: "H",
  LEAVE: "L",
  COMP_OFF: "C",
};

const statusTone: Record<RosterStatus, string> = {
  WORKING: "bg-[#e4f3e9] text-[#32704a]",
  WEEKLY_OFF: "bg-[#edf0f1] text-[#66747b]",
  HOLIDAY: "bg-[#fff0d3] text-[#96651d]",
  LEAVE: "bg-[#fde8e6] text-[#a24640]",
  COMP_OFF: "bg-[#e7f0fb] text-[#426b9b]",
};

export default async function RosterPage({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const params = await searchParams;
  const { year, month, value } = selectedMonth(first(params.month));
  const start = monthStart(year, month - 1);
  const end = monthStart(year, month);
  const [employees, processes, holidays, leaves, savedEntries] = await Promise.all([
    prisma.employee.findMany({ include: { pod: { select: { name: true } }, assignments: { select: { processId: true } } }, orderBy: [{ pod: { name: "asc" } }, { name: "asc" }] }),
    prisma.process.findMany({ include: { brand: { select: { name: true } } }, orderBy: { name: "asc" } }),
    prisma.holiday.findMany({ where: { date: { gte: start, lt: end } }, select: { date: true, name: true } }),
    prisma.leave.findMany({ where: { date: { gte: start, lt: end } }, select: { employeeId: true, date: true, type: true, status: true } }),
    prisma.rosterEntry.findMany({ where: { date: { gte: start, lt: end } }, select: { employeeId: true, date: true, status: true, locked: true } }),
  ]);

  const activeEmployees = employees.filter((employee) => employee.active);
  const lockedEntries = savedEntries.filter((entry) => entry.locked).map((entry) => ({
    employeeId: entry.employeeId,
    date: dateOnly(entry.date),
    status: entry.status,
    locked: true as const,
  }));
  const proposed = generateRoster({
    employees: activeEmployees.map((employee) => ({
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
    holidays: holidays.map((holiday) => dateOnly(holiday.date)),
    leaves: leaves.map((leave) => ({
      employeeId: leave.employeeId,
      date: dateOnly(leave.date),
      type: leave.type,
      status: leave.status,
    })),
    year,
    month,
    lockedEntries,
  });

  const days = getDaysInMonth(year, month).map((date) => ({ date, weekday: getWeekday(date), holidayName: holidays.find((holiday) => dateOnly(holiday.date) === date)?.name }));
  const savedByKey = new Map(savedEntries.map((entry) => [`${entry.employeeId}:${dateOnly(entry.date)}`, entry]));
  const processById = new Map(processes.map((process) => [process.id, process]));
  const gapsByBrand = new Map<string, Map<string, typeof proposed.unresolved>>();
  for (const gap of proposed.unresolved) {
    const process = processById.get(gap.processId);
    const brandName = process?.brand.name ?? "Unknown brand";
    const processName = process?.name ?? gap.processId;
    const processGroups = gapsByBrand.get(brandName) ?? new Map<string, typeof proposed.unresolved>();
    processGroups.set(processName, [...(processGroups.get(processName) ?? []), gap]);
    gapsByBrand.set(brandName, processGroups);
  }

  const generated = first(params.generated) === "1";
  const createdCount = generated ? Number(first(params.created) ?? 0) : savedEntries.length;
  const gapCount = generated ? proposed.unresolved.length : savedEntries.length ? proposed.unresolved.length : 0;
  const error = first(params.error);
  const monthName = monthLabel(year, month);

  return (
    <>
      <PageHeader eyebrow="Roster planning" title="Monthly roster" description="Generate daily working, weekly-off, holiday, leave, and comp-off statuses for your active team." action={<Badge tone="blue">{monthName}</Badge>} />
      <Feedback error={error} notice={generated ? "Roster generated. Locked entries were preserved." : undefined} />

      <Card className="mb-5">
        <CardHeading title="Generate a month" detail="Unlocked entries for this month will be replaced. Locked entries stay as they are." />
        <form action={generateRosterAction} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-end sm:p-6">
          <label className="block w-full max-w-xs"><span className="mb-1.5 block text-[11px] font-semibold text-[#53616a]">Roster month</span><input className="w-full rounded-xl border border-[#dfe4e7] bg-white px-3 py-2.5 text-[13px] text-[#24333b] outline-none focus:border-[#6eaa8b] focus:ring-3 focus:ring-[#e1f1e8]" type="month" name="month" defaultValue={value} required /></label>
          <SubmitButton>Generate roster</SubmitButton>
        </form>
      </Card>

      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <Card className="p-5"><div className="text-[11px] font-semibold text-[#839098]">Entries created</div><div className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#26363d]">{createdCount}</div><p className="mb-0 mt-1 text-[10px] text-[#939ea4]">{monthName} · includes generated employee-day rows</p></Card>
        <Card className="p-5"><div className="text-[11px] font-semibold text-[#839098]">Coverage gaps</div><div className={`mt-2 text-3xl font-semibold tracking-[-0.04em] ${gapCount ? "text-[#a46e1e]" : "text-[#397450]"}`}>{gapCount}</div><p className="mb-0 mt-1 text-[10px] text-[#939ea4]">Operating process-days below their minimum staffing</p></Card>
      </div>

      <Card className="mb-5">
        <CardHeading title="Unresolved coverage" detail="Every operating process below its minimum is listed by brand and process." />
        {gapCount === 0 ? <EmptyState title={generated || savedEntries.length ? "No coverage gaps" : "Generate to check coverage"} detail={generated || savedEntries.length ? "Every operating process meets its staffing minimum for this month." : "Generate a roster to create entries and review any process-days below minimum."} /> : (
          <div className="space-y-4 p-4 sm:p-5">
            {[...gapsByBrand.entries()].map(([brandName, processGroups]) => (
              <div key={brandName}>
                <h3 className="mb-2 text-xs font-bold text-[#33434a]">{brandName}</h3>
                <div className="space-y-2">{[...processGroups.entries()].map(([processName, gaps]) => (
                  <div key={`${brandName}-${processName}`} className="rounded-xl border border-[#edf0f1] bg-[#fcfdfd] p-3">
                    <div className="mb-2 flex items-center justify-between gap-3"><span className="text-xs font-semibold text-[#47575e]">{processName}</span><Badge tone="amber">{gaps.length} {gaps.length === 1 ? "gap" : "gaps"}</Badge></div>
                    <ul className="space-y-1.5">{gaps.map((gap) => <li key={`${gap.processId}-${gap.date}`} className="flex flex-col gap-1 text-[11px] text-[#7a878e] sm:flex-row sm:items-center sm:justify-between"><span className="font-medium text-[#58666d]">{gap.date}</span><span className="sm:text-right">{gap.reason}</span></li>)}</ul>
                  </div>
                ))}</div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <CardHeading title="Team calendar" detail="W working · O weekly off · H holiday · L leave · C comp-off. Holidays are highlighted." trailing={<Badge>{employees.length} employees</Badge>} />
        {employees.length === 0 ? <EmptyState title="No employees found" detail="Add employees and assignments before generating a roster." /> : (
          <TableWrap><table className="min-w-max border-collapse text-center text-[10px]">
            <thead><tr>
              <th className="sticky left-0 z-20 min-w-[190px] border-b border-r border-[#e9edef] bg-[#fafbfb] px-4 py-3 text-left font-bold uppercase tracking-[0.1em] text-[#87939a]">Employee</th>
              {days.map((day) => <th key={day.date} title={day.holidayName ?? `${day.weekday}, ${day.date}`} className={`min-w-[42px] border-b border-[#e9edef] px-1 py-2 ${day.holidayName ? "bg-[#fff1d6] text-[#95661d]" : "bg-[#fafbfb] text-[#87939a]"}`}><span className="block font-bold">{day.date.slice(-2)}</span><span className="mt-1 block text-[8px] font-medium">{day.weekday.slice(0, 1)}</span></th>)}
            </tr></thead>
            <tbody>{employees.map((employee) => <tr key={employee.id}>
              <th className="sticky left-0 z-10 border-b border-r border-[#eef0f2] bg-white px-4 py-2.5 text-left font-medium text-[#34434b]"><span className="block">{employee.name}{employee.active ? "" : " · inactive"}</span><span className="mt-0.5 block text-[9px] font-normal text-[#929da3]">{employee.pod.name}</span></th>
              {days.map((day) => {
                const entry = savedByKey.get(`${employee.id}:${day.date}`);
                return <td key={day.date} title={`${day.date} · ${day.holidayName ?? day.weekday}${entry ? ` · ${entry.status}${entry.locked ? " · locked" : ""}` : " · no roster entry"}`} className={`border-b border-[#f0f2f3] px-0.5 py-1.5 ${day.holidayName ? "bg-[#fffaf0]" : "bg-white"}`}>
                  {entry ? <span className={`mx-auto grid size-7 place-items-center rounded-lg font-bold ${statusTone[entry.status]}`}>{statusCode[entry.status]}</span> : <span className="text-[#d0d6d9]">·</span>}
                </td>;
              })}
            </tr>)}</tbody>
          </table></TableWrap>
        )}
      </Card>
    </>
  );
}
