import { connection } from "next/server";
import Link from "next/link";
import { generateRosterAction } from "@/app/roster/actions";
import { Badge, Card, CardHeading, EmptyState, Feedback, PageHeader, TableWrap } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import prisma from "@/lib/prisma";
import { generateRoster, type RosterStatus } from "@/lib/roster/generator";
import { getDaysInMonth, getWeekday } from "@/lib/roster/rules";
import { validateRoster } from "@/lib/roster/validator";
import { buildCoverageRow, buildEmployeeCalendar, groupByPod } from "@/lib/roster/views";
import { inputClass, secondaryButtonClass } from "@/components/ui";
import { RosterCell } from "@/app/roster/roster-cell";

type SearchParams = Promise<{
  month?: string | string[];
  generated?: string | string[];
  created?: string | string[];
  gaps?: string | string[];
  error?: string | string[];
  view?: string | string[];
  podId?: string | string[];
  brandId?: string | string[];
  processId?: string | string[];
  employeeId?: string | string[];
  workingDate?: string | string[];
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
  const [employees, processes, holidays, leaves, savedEntries, pods, brands] = await Promise.all([
    prisma.employee.findMany({ include: { pod: { select: { id: true, name: true, leadId: true } }, assignments: { select: { processId: true } } }, orderBy: [{ pod: { name: "asc" } }, { name: "asc" }] }),
    prisma.process.findMany({ include: { brand: { select: { name: true } } }, orderBy: { name: "asc" } }),
    prisma.holiday.findMany({ where: { date: { gte: start, lt: end } }, select: { date: true, name: true } }),
    prisma.leave.findMany({ where: { date: { gte: start, lt: end } }, select: { employeeId: true, date: true, type: true, status: true } }),
    prisma.rosterEntry.findMany({ where: { date: { gte: start, lt: end } }, select: { employeeId: true, date: true, status: true, locked: true } }),
    prisma.pod.findMany({ orderBy: { name: "asc" } }),
    prisma.brand.findMany({ orderBy: { name: "asc" } }),
  ]);

  const views = ["company", "pod", "brand", "process", "employee"] as const;
  type RosterView = typeof views[number];
  const requestedView = first(params.view);
  const view: RosterView = views.includes(requestedView as RosterView) ? requestedView as RosterView : "company";
  const selectedPod = pods.find((item) => item.id === first(params.podId)) ?? pods[0];
  const selectedBrand = brands.find((item) => item.id === first(params.brandId)) ?? brands[0];
  const selectedProcess = processes.find((item) => item.id === first(params.processId)) ?? processes[0];
  const selectedEmployee = employees.find((item) => item.id === first(params.employeeId)) ?? employees[0];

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
  const validation = validateRoster({
    year,
    month,
    employees: employees.map((employee) => ({
      id: employee.id,
      name: employee.name,
      podId: employee.podId,
      weeklyOffPreference: employee.weeklyOffPreference,
      active: employee.active,
    })),
    assignments: employees.flatMap((employee) => employee.assignments.map((assignment) => ({ employeeId: employee.id, processId: assignment.processId }))),
    processes: processes.map((process) => ({
      id: process.id,
      name: process.name,
      brandId: process.brandId,
      brandName: process.brand.name,
      operatingRule: process.operatingRule,
      minStaffPerDay: process.minStaffPerDay,
      minStaffOverrides: process.minStaffOverrides,
    })),
    holidays: holidays.map((holiday) => dateOnly(holiday.date)),
    leaves: leaves.map((leave) => ({ employeeId: leave.employeeId, date: dateOnly(leave.date), type: leave.type, status: leave.status })),
    entries: savedEntries.map((entry) => ({ employeeId: entry.employeeId, date: dateOnly(entry.date), status: entry.status })),
  });

  const days = getDaysInMonth(year, month).map((date) => ({ date, weekday: getWeekday(date), holidayName: holidays.find((holiday) => dateOnly(holiday.date) === date)?.name }));
  const holidaySet = new Set(holidays.map((holiday) => dateOnly(holiday.date)));
  const viewEntries = savedEntries.map((entry) => ({ employeeId: entry.employeeId, date: dateOnly(entry.date), status: entry.status }));
  const flattenedEmployees = employees.map((employee) => ({ ...employee, podName: employee.pod.name, podLeadId: employee.pod.leadId }));
  const groupedPods = groupByPod(flattenedEmployees);
  const processIdsForBrand = processes.filter((process) => process.brandId === selectedBrand?.id);
  const selectedProcessIds = view === "brand" ? new Set(processIdsForBrand.map((process) => process.id)) : view === "process" ? new Set(selectedProcess ? [selectedProcess.id] : []) : null;
  const visibleEmployees = view === "pod" ? employees.filter((employee) => employee.podId === selectedPod?.id)
    : selectedProcessIds ? employees.filter((employee) => employee.assignments.some((assignment) => selectedProcessIds.has(assignment.processId)))
    : employees;
  const coverageProcesses = view === "brand" ? processIdsForBrand : view === "process" && selectedProcess ? [selectedProcess] : [];
  const workingDateCandidate = first(params.workingDate);
  const workingDate = workingDateCandidate && /^\d{4}-\d{2}-\d{2}$/.test(workingDateCandidate) && workingDateCandidate.startsWith(value) ? workingDateCandidate : `${value}-01`;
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
      <PageHeader eyebrow="Roster planning" title="Monthly roster" description="Generate daily working, weekly-off, holiday, leave, and comp-off statuses for your active team." action={<div className="flex flex-wrap items-center gap-2"><Badge tone="blue">{monthName}</Badge><Link href={`/validation?month=${value}`} className="rounded-full"><Badge tone={validation.summary.mandatory ? "red" : "green"}>Validation: {validation.summary.mandatory} mandatory, {validation.summary.warning} warnings</Badge></Link></div>} />
      <Feedback error={error} notice={generated ? "Roster generated. Locked entries were preserved." : undefined} />

      <Card className="mb-5">
        <CardHeading title="Generate a month" detail="Unlocked entries for this month will be replaced. Locked entries stay as they are." />
        <form action={generateRosterAction} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-end sm:p-6">
          <label className="block w-full max-w-xs"><span className="mb-1.5 block text-[11px] font-semibold text-[#53616a]">Roster month</span><input className="w-full rounded-xl border border-[#dfe4e7] bg-white px-3 py-2.5 text-[13px] text-[#24333b] outline-none focus:border-[#6eaa8b] focus:ring-3 focus:ring-[#e1f1e8]" type="month" name="month" defaultValue={value} required /></label>
          <SubmitButton>Generate roster</SubmitButton>
        </form>
      </Card>

      <Card className="mb-5">
        <CardHeading title="Roster view" detail="Choose a team, responsibility, or employee calendar." />
        <form method="get" className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-end">
          <input type="hidden" name="month" value={value} />
          <label className="min-w-36 flex-1"><span className="mb-1 block text-[10px] font-semibold text-[#53616a]">View</span><select className={inputClass} name="view" defaultValue={view}>{views.map((item) => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}</select></label>
          {view === "pod" && <label className="min-w-40 flex-1"><span className="mb-1 block text-[10px] font-semibold text-[#53616a]">Pod</span><select className={inputClass} name="podId" defaultValue={selectedPod?.id}>{pods.map((pod) => <option key={pod.id} value={pod.id}>{pod.name}</option>)}</select></label>}
          {view === "brand" && <label className="min-w-40 flex-1"><span className="mb-1 block text-[10px] font-semibold text-[#53616a]">Brand</span><select className={inputClass} name="brandId" defaultValue={selectedBrand?.id}>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label>}
          {view === "process" && <label className="min-w-40 flex-1"><span className="mb-1 block text-[10px] font-semibold text-[#53616a]">Process</span><select className={inputClass} name="processId" defaultValue={selectedProcess?.id}>{processes.map((process) => <option key={process.id} value={process.id}>{process.brand.name} · {process.name}</option>)}</select></label>}
          {view === "employee" && <label className="min-w-40 flex-1"><span className="mb-1 block text-[10px] font-semibold text-[#53616a]">Employee</span><select className={inputClass} name="employeeId" defaultValue={selectedEmployee?.id}>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}</select></label>}
          <button className={secondaryButtonClass} type="submit">Show view</button>
          <div className="flex w-full flex-wrap gap-2 pt-1">{views.map((item) => <Link key={item} href={`/roster?view=${item}&month=${value}`} className={`rounded-full px-3 py-1.5 text-[10px] font-semibold ${view === item ? "bg-[#1e4545] text-white" : "bg-[#f0f2f3] text-[#65737a]"}`}>{item[0].toUpperCase() + item.slice(1)}</Link>)}</div>
        </form>
      </Card>

      <Card className="mb-5">
        <CardHeading title="Who’s working?" detail={`Saved roster for ${workingDate}. Employees without an entry are shown as not scheduled.`} />
        <form method="get" className="flex flex-wrap items-end gap-3 border-b border-[#eef0f2] px-5 py-3">
          <input type="hidden" name="month" value={value} /><input type="hidden" name="view" value={view} />
          {view === "pod" && <input type="hidden" name="podId" value={selectedPod?.id} />}{view === "brand" && <input type="hidden" name="brandId" value={selectedBrand?.id} />}{view === "process" && <input type="hidden" name="processId" value={selectedProcess?.id} />}{view === "employee" && <input type="hidden" name="employeeId" value={selectedEmployee?.id} />}
          <label className="w-full max-w-xs"><span className="mb-1 block text-[10px] font-semibold text-[#53616a]">Date</span><input className={inputClass} type="date" name="workingDate" min={`${value}-01`} max={days.at(-1)?.date} defaultValue={workingDate} /></label><button className={secondaryButtonClass} type="submit">Show team</button>
        </form>
        <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
          <div><h3 className="mb-2 text-xs font-bold text-[#33434a]">Working by brand</h3>{processes.length ? <div className="space-y-2">{brands.map((brand) => { const brandProcesses = processes.filter((process) => process.brandId === brand.id); const workers = brandProcesses.flatMap((process) => employees.filter((employee) => employee.assignments.some((assignment) => assignment.processId === process.id) && savedByKey.get(`${employee.id}:${workingDate}`)?.status === "WORKING").map((employee) => `${employee.name} · ${process.name}`)); return workers.length ? <div key={brand.id} className="rounded-xl bg-[#f8faf9] p-3"><div className="mb-1 text-[11px] font-semibold text-[#42535a]">{brand.name}</div><div className="text-[11px] leading-5 text-[#66757c]">{workers.join(", ")}</div></div> : null; })}</div> : <p className="text-xs text-[#87939a]">No brands yet.</p>}</div>
          <div><h3 className="mb-2 text-xs font-bold text-[#33434a]">Off or unscheduled</h3><div className="space-y-1.5">{employees.filter((employee) => savedByKey.get(`${employee.id}:${workingDate}`)?.status !== "WORKING").map((employee) => { const entry = savedByKey.get(`${employee.id}:${workingDate}`); const reason = entry ? ({ WEEKLY_OFF: "weekly off", HOLIDAY: "holiday", LEAVE: "leave", COMP_OFF: "comp-off" } as const)[entry.status as "WEEKLY_OFF" | "HOLIDAY" | "LEAVE" | "COMP_OFF"] : "no roster entry"; return <div key={employee.id} className="flex justify-between gap-2 text-[11px]"><span className="text-[#53616a]">{employee.name}</span><span className="text-[#87939a]">{reason}</span></div>; })}</div></div>
        </div>
      </Card>

      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <Card className="p-5"><div className="text-[11px] font-semibold text-[#839098]">Entries created</div><div className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#26363d]">{createdCount}</div><p className="mb-0 mt-1 text-[10px] text-[#939ea4]">{monthName} · includes generated employee-day rows</p></Card>
        <Card className="p-5"><div className="text-[11px] font-semibold text-[#839098]">Coverage gaps</div><div className={`mt-2 text-3xl font-semibold tracking-[-0.04em] ${gapCount ? "text-[#a46e1e]" : "text-[#397450]"}`}>{gapCount}</div><p className="mb-0 mt-1 text-[10px] text-[#939ea4]">Operating process-days below their minimum staffing</p></Card>
      </div>

      <Card className="mb-5">
        {view === "employee" && selectedEmployee ? (() => {
        const calendar = buildEmployeeCalendar(year, month, selectedEmployee.id, viewEntries, holidays.map((holiday) => ({ date: dateOnly(holiday.date), name: holiday.name })));
        const assigned = selectedEmployee.assignments.map((assignment) => processes.find((process) => process.id === assignment.processId)).filter((process): process is typeof processes[number] => Boolean(process));
        return <Card className="mb-5"><CardHeading title={selectedEmployee.name} detail={`${selectedEmployee.pod.name} · ${assigned.map((process) => `${process.brand.name} ${process.name}`).join(" · ") || "No assignments"}`} trailing={<Badge tone="blue">Personal calendar</Badge>} />
          <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-5">{[["Working days", calendar.totals.workingDays], ["Weekly offs", calendar.totals.weeklyOffs], ["Holidays", calendar.totals.holidays], ["Leaves", calendar.totals.leaves], ["Comp-offs", calendar.totals.compOffs]].map(([label, count]) => <div key={String(label)} className="rounded-xl bg-[#f8faf9] p-3"><div className="text-[10px] text-[#839098]">{label}</div><div className="mt-1 text-xl font-semibold text-[#26363d]">{count}</div></div>)}</div>
          <div className="grid grid-cols-7 gap-1 p-3 sm:gap-2 sm:p-5">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <div key={day} className="p-1 text-center text-[10px] font-bold text-[#87939a]">{day}</div>)}{calendar.weeks.flatMap((week, weekIndex) => week.map((day, dayIndex) => day ? <div key={day.date} title={day.holidayName ?? day.status ?? "No entry"} className={`min-h-16 rounded-xl p-2 text-[10px] sm:min-h-20 ${day.status ? statusTone[day.status] : "bg-[#f8faf9] text-[#a6afb5]"}`}><div className="font-semibold">{day.date.slice(-2)}</div><div className="mt-1 font-medium">{day.holidayName ?? (day.status ? ({ WORKING: "Working", WEEKLY_OFF: "Weekly off", HOLIDAY: "Holiday", LEAVE: "Leave", COMP_OFF: "Comp-off" } as const)[day.status] : "—")}</div></div> : <div key={`${weekIndex}-${dayIndex}`} />))}</div>
        </Card>;
      })() : null}

      <Card>
        <CardHeading title={view === "company" ? "Team calendar by pod" : view === "pod" ? `${selectedPod?.name ?? "Pod"} calendar` : view === "brand" ? `${selectedBrand?.name ?? "Brand"} calendar` : view === "process" ? `${selectedProcess?.brand.name ?? "Process"} · ${selectedProcess?.name ?? ""}` : "Assigned team calendar"} detail="W working · O weekly off · H holiday · L leave · C comp-off. Holidays are highlighted." trailing={<Badge>{visibleEmployees.length} employees</Badge>} />
        {visibleEmployees.length === 0 ? <EmptyState title="No employees found" detail="Add employees and assignments before generating a roster." /> : (
          <TableWrap><table className="min-w-max border-collapse text-center text-[10px]">
            <thead><tr>
              <th className="sticky left-0 z-20 min-w-[190px] border-b border-r border-[#e9edef] bg-[#fafbfb] px-4 py-3 text-left font-bold uppercase tracking-[0.1em] text-[#87939a]">Employee</th>
              {days.map((day) => <th key={day.date} title={day.holidayName ?? `${day.weekday}, ${day.date}`} className={`min-w-[42px] border-b border-[#e9edef] px-1 py-2 ${day.holidayName ? "bg-[#fff1d6] text-[#95661d]" : "bg-[#fafbfb] text-[#87939a]"}`}><span className="block font-bold">{day.date.slice(-2)}</span><span className="mt-1 block text-[8px] font-medium">{day.weekday.slice(0, 1)}</span></th>)}
            </tr></thead>
            <tbody>{coverageProcesses.map((process) => { const assignedIds = employees.filter((employee) => employee.assignments.some((assignment) => assignment.processId === process.id)).map((employee) => employee.id); const row = buildCoverageRow(process, assignedIds, days.map((day) => day.date), viewEntries, holidaySet); return <tr key={`coverage-${process.id}`}><th className="sticky left-0 z-10 border-b border-r border-[#eef0f2] bg-[#f8faf9] px-4 py-2 text-left text-[10px] font-semibold text-[#34434b]">Coverage · {process.brand.name} {process.name}</th>{row.map((cell) => <td key={cell.date} className={`min-w-[42px] border-b px-0.5 py-1.5 font-bold ${cell.state === "CLOSED" ? "bg-[#f0f2f3] text-[#87939a]" : cell.state === "SHORT" ? "bg-[#fde8e6] text-[#a24640]" : "bg-[#e4f3e9] text-[#32704a]"}`}>{cell.state === "CLOSED" ? "closed" : `${cell.working}/${cell.required}`}</td>)}</tr>; })}{(view === "company" ? groupedPods.flatMap((group) => [{ kind: "pod" as const, group }, ...group.members.filter((employee) => visibleEmployees.some((visible) => visible.id === employee.id)).map((employee) => ({ kind: "employee" as const, employee, leadId: group.leadId }))]) : visibleEmployees.map((employee) => ({ kind: "employee" as const, employee, leadId: employee.pod.leadId }))).map((row) => row.kind === "pod" ? <tr key={`pod-${row.group.podId}`}><th colSpan={days.length + 1} className="border-b border-[#e9edef] bg-[#f5f8f6] px-4 py-2 text-left text-[10px] font-bold uppercase tracking-wide text-[#54705f]">{row.group.podName}</th></tr> : <tr key={row.employee.id}>{(() => { const employee = row.employee; const isLead = row.leadId === employee.id; return <>
              <th className="sticky left-0 z-10 border-b border-r border-[#eef0f2] bg-white px-4 py-2.5 text-left font-medium text-[#34434b]"><span className="flex items-center gap-2">{employee.name}{!employee.active ? " · inactive" : ""}{isLead ? <Badge tone="green">Pod lead</Badge> : null}</span><span className="mt-0.5 block text-[9px] font-normal text-[#929da3]">{employee.pod.name}</span></th>
              {days.map((day) => {
                const entry = savedByKey.get(`${employee.id}:${day.date}`);
                return <td key={day.date} title={`${day.date} · ${day.holidayName ?? day.weekday}${entry ? ` · ${entry.status}${entry.locked ? " · locked" : ""}` : " · no roster entry"}`} className={`border-b border-[#f0f2f3] px-0.5 py-1.5 ${day.holidayName ? "bg-[#fffaf0]" : "bg-white"}`}>
                  <RosterCell employeeId={employee.id} employeeName={employee.name} date={day.date} month={value} status={entry?.status ?? null} locked={entry?.locked ?? false} holiday={Boolean(day.holidayName)} holidayName={day.holidayName} />
                </td>;
              })}
            </>; })()}</tr>)}</tbody>
          </table></TableWrap>
        )}
      </Card>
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

    </>
  );
}
