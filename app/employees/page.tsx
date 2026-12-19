import {
  createEmployee,
  createPod,
  deleteEmployee,
  deletePod,
  updateEmployee,
  updatePod,
  updatePodLead,
} from "@/app/actions";
import { Badge, Card, CardHeading, dangerButtonClass, EmptyState, Field, Feedback, inputClass, PageHeader, secondaryButtonClass, TableWrap, tableClass, tdClass, thClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import prisma from "@/lib/prisma";
import { connection } from "next/server";

const weekdays = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

function queryValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function EmployeesPage({ searchParams }: PageProps<"/employees">) {
  await connection();
  const [employees, pods, params] = await Promise.all([
    prisma.employee.findMany({ include: { pod: true, _count: { select: { assignments: true } } }, orderBy: [{ pod: { name: "asc" } }, { name: "asc" }] }),
    prisma.pod.findMany({ include: { lead: { select: { id: true, name: true } }, members: { select: { id: true, name: true } }, _count: { select: { members: true } } }, orderBy: { name: "asc" } }),
    searchParams,
  ]);
  const error = queryValue(params.error);
  const notice = queryValue(params.notice);

  return (
    <>
      <PageHeader eyebrow="People & teams" title="Employees" description="Manage your people, pod membership, and team leads." action={<Badge tone="green">{employees.length} employees · {pods.length} pods</Badge>} />
      <Feedback error={error} notice={notice} />

      <div className="mb-5 grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(270px,0.75fr)]">
        <Card>
          <CardHeading title="Add an employee" detail="New team members start as active." />
          <form action={createEmployee} className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
            <Field label="Full name"><input className={inputClass} name="name" placeholder="e.g. Aditi Rao" required minLength={2} /></Field>
            <Field label="Work email"><input className={inputClass} name="email" type="email" placeholder="name@company.com" required /></Field>
            <Field label="Pod"><select className={inputClass} name="podId" required defaultValue=""><option value="" disabled>{pods.length ? "Choose a pod" : "Create a pod first"}</option>{pods.map((pod) => <option key={pod.id} value={pod.id}>{pod.name}</option>)}</select></Field>
            <Field label="Weekly off preference"><select className={inputClass} name="weeklyOffPreference" defaultValue=""><option value="">No preference</option>{weekdays.map((day) => <option key={day} value={day}>{day}</option>)}</select></Field>
            <div className="sm:col-span-2"><SubmitButton>Add employee</SubmitButton></div>
          </form>
        </Card>

        <Card>
          <CardHeading title="Add a pod" detail="Add members after creating the pod, then choose a lead." />
          <form action={createPod} className="flex flex-col gap-4 p-5 sm:p-6">
            <Field label="Pod name"><input className={inputClass} name="name" placeholder="e.g. West Region" required minLength={2} /></Field>
            <SubmitButton>Add pod</SubmitButton>
          </form>
        </Card>
      </div>

      <Card className="mb-5">
        <CardHeading title="Employee directory" detail="Pod leads are marked in the team column. Edit employee details inline." />
        {employees.length === 0 ? <EmptyState title="No employees yet" detail="Add an employee above to start building your team directory." /> : (
          <TableWrap><table className={tableClass}>
            <thead><tr><th className={thClass}>Employee</th><th className={thClass}>Pod</th><th className={thClass}>Weekly off</th><th className={thClass}>Assignments</th><th className={thClass}>Status</th><th className={thClass}>Actions</th></tr></thead>
            <tbody>{employees.map((employee) => (
              <tr key={employee.id}>
                <td className={tdClass}><div className="font-semibold text-[#304049]">{employee.name}</div><div className="mt-1 text-[10px] text-[#929da3]">{employee.email}</div></td>
                <td className={tdClass}><div className="flex flex-wrap items-center gap-1.5"><span>{employee.pod.name}</span>{employee.pod.leadId === employee.id ? <Badge tone="green">Pod lead</Badge> : null}</div></td>
                <td className={tdClass}>{employee.weeklyOffPreference ? <Badge>{employee.weeklyOffPreference}</Badge> : <span className="text-[#a4adb2]">Flexible</span>}</td>
                <td className={tdClass}><span className="font-semibold text-[#36464e]">{employee._count.assignments}</span></td>
                <td className={tdClass}><Badge tone={employee.active ? "green" : "neutral"}>{employee.active ? "Active" : "Inactive"}</Badge></td>
                <td className={tdClass}><div className="flex items-center gap-1.5">
                  <details className="relative"><summary className={`${secondaryButtonClass} cursor-pointer list-none`}>Edit</summary><div className="absolute right-0 z-20 mt-2 w-[min(88vw,460px)] rounded-2xl border border-[#e3e8e9] bg-white p-4 shadow-xl sm:p-5">
                    <form action={updateEmployee.bind(null, employee.id)} className="grid gap-3 sm:grid-cols-2">
                      <Field label="Full name"><input className={inputClass} name="name" defaultValue={employee.name} required minLength={2} /></Field>
                      <Field label="Work email"><input className={inputClass} name="email" type="email" defaultValue={employee.email} required /></Field>
                      <Field label="Pod"><select className={inputClass} name="podId" defaultValue={employee.podId} required>{pods.map((pod) => <option key={pod.id} value={pod.id}>{pod.name}</option>)}</select></Field>
                      <Field label="Weekly off"><select className={inputClass} name="weeklyOffPreference" defaultValue={employee.weeklyOffPreference ?? ""}><option value="">No preference</option>{weekdays.map((day) => <option key={day} value={day}>{day}</option>)}</select></Field>
                      <label className="flex items-center gap-2 text-xs text-[#58666e] sm:col-span-2"><input type="checkbox" name="active" defaultChecked={employee.active} className="size-4 accent-[#28605a]" />Active employee</label>
                      <div className="sm:col-span-2"><SubmitButton>Save employee</SubmitButton></div>
                    </form>
                  </div></details>
                  <form action={deleteEmployee.bind(null, employee.id)}><button className={dangerButtonClass} type="submit">Delete</button></form>
                </div></td>
              </tr>
            ))}</tbody>
          </table></TableWrap>
        )}
      </Card>

      <Card>
        <CardHeading title="Pods" detail="Each lead must be selected from employees who belong to that pod." />
        {pods.length === 0 ? <EmptyState title="No pods yet" detail="Create a pod above, then add employees and assign a lead." /> : (
          <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3">
            {pods.map((pod) => (
              <div key={pod.id} className="rounded-2xl border border-[#ebeeef] p-4">
                <div className="mb-3 flex items-start justify-between gap-3"><div><h3 className="text-sm font-semibold text-[#314149]">{pod.name}</h3><p className="mt-1 text-[11px] text-[#89959b]">{pod._count.members} {pod._count.members === 1 ? "member" : "members"}</p></div><Badge tone="blue">Pod</Badge></div>
                <form action={updatePodLead.bind(null, pod.id)} className="mb-3 flex gap-2">
                  <select className={`${inputClass} min-w-0 py-2 text-xs`} name="leadId" defaultValue={pod.leadId ?? ""} aria-label={`Lead for ${pod.name}`}><option value="">Choose a lead</option>{pod.members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select>
                  <SubmitButton className={secondaryButtonClass}>Set lead</SubmitButton>
                </form>
                <p className="mb-3 text-[10px] text-[#8b979d]">Current lead: <span className="font-semibold text-[#50645b]">{pod.lead?.name ?? "Not set"}</span></p>
                <div className="flex items-center justify-between border-t border-[#f0f2f3] pt-3">
                  <details className="relative"><summary className="cursor-pointer list-none text-[11px] font-semibold text-[#54736a] hover:text-[#28605a]">Rename pod</summary><div className="absolute left-0 z-10 mt-2 w-64 rounded-xl border border-[#e3e8e9] bg-white p-3 shadow-xl"><form action={updatePod.bind(null, pod.id)} className="flex gap-2"><input className={inputClass} name="name" defaultValue={pod.name} required minLength={2} /><SubmitButton className={secondaryButtonClass}>Save</SubmitButton></form></div></details>
                  <form action={deletePod.bind(null, pod.id)}><button className={dangerButtonClass} type="submit">Delete pod</button></form>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
