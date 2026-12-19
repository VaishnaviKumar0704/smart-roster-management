import { createHoliday, createLeave, deleteHoliday, deleteLeave, updateLeaveStatus } from "@/app/actions";
import { Badge, Card, CardHeading, dangerButtonClass, EmptyState, Field, Feedback, inputClass, PageHeader, secondaryButtonClass, TableWrap, tableClass, tdClass, thClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import prisma from "@/lib/prisma";
import { connection } from "next/server";

function queryValue(value: string | string[] | undefined) { return Array.isArray(value) ? value[0] : value; }
function formatDate(date: Date) { return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date); }

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  await connection();
  const [holidays, leaves, employees, params] = await Promise.all([
    prisma.holiday.findMany({ orderBy: { date: "asc" } }),
    prisma.leave.findMany({
      include: { employee: { select: { name: true, email: true, pod: { select: { name: true } } } } },
      orderBy: [{ date: "asc" }, { employee: { name: "asc" } }],
    }),
    prisma.employee.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, pod: { select: { name: true } } } }),
    searchParams,
  ]);

  return (
    <>
      <PageHeader eyebrow="Time away" title="Calendar & leave" description="Maintain company holidays and review planned leave and comp-off requests." action={<Badge tone="blue">{holidays.length} holidays · {leaves.length} leave entries</Badge>} />
      <Feedback error={queryValue(params.error)} notice={queryValue(params.notice)} />

      <div className="mb-5 grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeading title="Add a holiday" detail="A date can only have one holiday record." />
          <form action={createHoliday} className="grid gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:p-6">
            <Field label="Holiday name"><input className={inputClass} name="name" placeholder="e.g. Republic Day" required minLength={2} /></Field>
            <Field label="Date"><input className={inputClass} name="date" type="date" required /></Field>
            <SubmitButton>Add holiday</SubmitButton>
          </form>
        </Card>
        <Card>
          <CardHeading title="Add leave or comp-off" detail="Choose an employee, date, type, and approval status." />
          <form action={createLeave} className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
            <Field label="Employee"><select className={inputClass} name="employeeId" defaultValue="" required><option value="" disabled>Choose an employee</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name} · {employee.pod.name}</option>)}</select></Field>
            <Field label="Date"><input className={inputClass} name="date" type="date" required /></Field>
            <Field label="Type"><select className={inputClass} name="type" defaultValue="PLANNED_LEAVE"><option value="PLANNED_LEAVE">Planned leave</option><option value="COMP_OFF">Comp-off</option></select></Field>
            <Field label="Status"><select className={inputClass} name="status" defaultValue="PENDING"><option value="PENDING">Pending</option><option value="APPROVED">Approved</option></select></Field>
            <div className="sm:col-span-2"><SubmitButton>Add leave entry</SubmitButton></div>
          </form>
        </Card>
      </div>

      <Card className="mb-5">
        <CardHeading title="Company holidays" detail="Observed dates used by the operating calendar." />
        {holidays.length === 0 ? <EmptyState title="No holidays set" detail="Add company-observed dates above." /> : <TableWrap><table className={tableClass}>
          <thead><tr><th className={thClass}>Date</th><th className={thClass}>Holiday</th><th className={thClass}>Action</th></tr></thead>
          <tbody>{holidays.map((holiday) => <tr key={holiday.id}><td className={tdClass}>{formatDate(holiday.date)}</td><td className={`${tdClass} font-semibold text-[#36464e]`}>{holiday.name}</td><td className={tdClass}><form action={deleteHoliday.bind(null, holiday.id)}><button type="submit" className={dangerButtonClass}>Delete</button></form></td></tr>)}</tbody>
        </table></TableWrap>}
      </Card>

      <Card>
        <CardHeading title="Leave & comp-off" detail="Update the approval state inline or remove an entry." />
        {leaves.length === 0 ? <EmptyState title="No leave entries" detail="Add a planned leave or comp-off above to get started." /> : <TableWrap><table className={tableClass}>
          <thead><tr><th className={thClass}>Employee</th><th className={thClass}>Date</th><th className={thClass}>Type</th><th className={thClass}>Status</th><th className={thClass}>Actions</th></tr></thead>
          <tbody>{leaves.map((leave) => <tr key={leave.id}>
            <td className={tdClass}><div className="font-semibold text-[#35454c]">{leave.employee.name}</div><div className="mt-1 text-[10px] text-[#929da3]">{leave.employee.pod.name} · {leave.employee.email}</div></td>
            <td className={tdClass}>{formatDate(leave.date)}</td>
            <td className={tdClass}><Badge tone={leave.type === "COMP_OFF" ? "blue" : "neutral"}>{leave.type === "COMP_OFF" ? "Comp-off" : "Planned leave"}</Badge></td>
            <td className={tdClass}><Badge tone={leave.status === "APPROVED" ? "green" : "amber"}>{leave.status === "APPROVED" ? "Approved" : "Pending"}</Badge></td>
            <td className={tdClass}><div className="flex flex-wrap items-center gap-2"><form action={updateLeaveStatus.bind(null, leave.id)} className="flex items-center gap-1.5"><select className="rounded-lg border border-[#e0e5e7] bg-white px-2 py-1.5 text-[10px] text-[#506068]" name="status" defaultValue={leave.status} aria-label={`Status for ${leave.employee.name}`}><option value="PENDING">Pending</option><option value="APPROVED">Approved</option></select><SubmitButton className={secondaryButtonClass}>Save</SubmitButton></form><form action={deleteLeave.bind(null, leave.id)}><button type="submit" className={dangerButtonClass}>Delete</button></form></div></td>
          </tr>)}</tbody>
        </table></TableWrap>}
      </Card>
    </>
  );
}
