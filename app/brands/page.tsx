import {
  createBrand,
  createProcess,
  deleteBrand,
  deleteProcess,
  updateBrand,
  updateProcess,
} from "@/app/actions";
import { Badge, Card, CardHeading, dangerButtonClass, EmptyState, Field, Feedback, inputClass, PageHeader, secondaryButtonClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import prisma from "@/lib/prisma";
import { connection } from "next/server";

const rules = [
  { value: "ALL_365", label: "All 365 days" },
  { value: "DAILY_EXCEPT_HOLIDAYS", label: "Daily except holidays" },
  { value: "MON_SAT_EXCEPT_HOLIDAYS", label: "Mon–Sat except holidays" },
];
const processNames = ["CS", "ACC", "NDR", "Retention"];
const ruleLabel = Object.fromEntries(rules.map((rule) => [rule.value, rule.label]));
const valueFromQuery = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

export default async function BrandsPage({ searchParams }: PageProps<"/brands">) {
  await connection();
  const [brands, params] = await Promise.all([
    prisma.brand.findMany({
      include: {
        processes: {
          include: { assignments: { include: { employee: { select: { id: true, name: true, active: true } } } } },
          orderBy: { name: "asc" },
        },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    searchParams,
  ]);
  const processCount = brands.reduce((total, brand) => total + brand.processes.length, 0);

  return (
    <>
      <PageHeader eyebrow="Service catalog" title="Brands & processes" description="Define the work each brand needs, its operating calendar, and daily staffing minimums." action={<Badge tone="blue">{brands.length} brands · {processCount} processes</Badge>} />
      <Feedback error={valueFromQuery(params.error)} notice={valueFromQuery(params.notice)} />

      <Card className="mb-5">
        <CardHeading title="Add a brand" detail="Brands can have multiple service processes." />
        <form action={createBrand} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-end sm:p-6">
          <div className="w-full max-w-xl"><Field label="Brand name"><input className={inputClass} name="name" placeholder="e.g. Northstar Outdoors" required minLength={2} /></Field></div>
          <SubmitButton>Add brand</SubmitButton>
        </form>
      </Card>

      <div className="space-y-3">
        {brands.length === 0 ? <Card><EmptyState title="No brands yet" detail="Add a brand above, then create its processes." /></Card> : brands.map((brand) => (
          <Card key={brand.id} className="overflow-hidden">
            <details>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 marker:hidden sm:px-6">
                <span className="flex min-w-0 items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#edf2fb] text-[#5572a0]">◇</span><span className="min-w-0"><span className="block truncate text-sm font-semibold text-[#2c3c44]">{brand.name}</span><span className="mt-1 block text-[10px] text-[#89959c]">{brand.processes.length} {brand.processes.length === 1 ? "process" : "processes"}</span></span></span>
                <span className="flex items-center gap-2"><Badge>{brand.processes.length} processes</Badge><span className="text-[#8d9aa0]">⌄</span></span>
              </summary>
              <div className="border-t border-[#eef0f2] bg-[#fcfdfd] px-4 py-4 sm:px-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <details className="relative"><summary className={`${secondaryButtonClass} cursor-pointer list-none`}>Rename brand</summary><div className="absolute left-0 z-20 mt-2 w-[min(86vw,360px)] rounded-xl border border-[#e3e8e9] bg-white p-3 shadow-xl"><form action={updateBrand.bind(null, brand.id)} className="flex gap-2"><input className={inputClass} name="name" defaultValue={brand.name} required minLength={2} /><SubmitButton className={secondaryButtonClass}>Save</SubmitButton></form></div></details>
                    <form action={deleteBrand.bind(null, brand.id)}><button type="submit" className={dangerButtonClass}>Delete brand</button></form>
                  </div>
                  <span className="text-[10px] text-[#96a0a5]">{brand.processes.reduce((sum, process) => sum + process.assignments.length, 0)} employee assignments</span>
                </div>

                <div className="mb-4 rounded-xl border border-[#eaf0ec] bg-white p-4">
                  <div className="mb-3 text-[11px] font-semibold text-[#45554e]">Add a process</div>
                  <form action={createProcess.bind(null, brand.id)} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5 xl:items-end">
                    <Field label="Process"><select className={inputClass} name="name" defaultValue="CS">{processNames.map((name) => <option key={name}>{name}</option>)}</select></Field>
                    <Field label="Operating rule"><select className={inputClass} name="operatingRule" defaultValue="DAILY_EXCEPT_HOLIDAYS">{rules.map((rule) => <option key={rule.value} value={rule.value}>{rule.label}</option>)}</select></Field>
                    <Field label="Min staff / day"><input className={inputClass} name="minStaffPerDay" type="number" min={1} max={100} defaultValue={1} required /></Field>
                    <Field label="Min staff overrides" hint='Optional JSON, e.g. {"dates":{"2027-03-20":2}}'><input className={inputClass} name="minStaffOverrides" placeholder="Optional JSON object" /></Field>
                    <SubmitButton>Add process</SubmitButton>
                  </form>
                </div>

                {brand.processes.length === 0 ? <div className="rounded-xl border border-dashed border-[#dce4df] py-7 text-center text-xs text-[#87958d]">No processes on this brand yet.</div> : (
                  <div className="space-y-2">
                    {brand.processes.map((process) => (
                      <div key={process.id} className="rounded-xl border border-[#e9edef] bg-white px-4 py-3">
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                          <div className="flex flex-wrap items-center gap-2"><span className="mr-1 text-xs font-bold text-[#34444b]">{process.name}</span><Badge tone="blue">{ruleLabel[process.operatingRule]}</Badge><Badge>Min {process.minStaffPerDay} / day</Badge>{process.minStaffOverrides ? <Badge tone="amber">Overrides</Badge> : null}</div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] text-[#8b979d]">{process.assignments.length} assigned</span>
                            <details className="relative"><summary className={`${secondaryButtonClass} cursor-pointer list-none`}>Edit</summary><div className="absolute right-0 z-20 mt-2 w-[min(88vw,520px)] rounded-2xl border border-[#e3e8e9] bg-white p-4 shadow-xl sm:p-5">
                              <form action={updateProcess.bind(null, process.id)} className="grid gap-3 sm:grid-cols-2">
                                <Field label="Process"><select className={inputClass} name="name" defaultValue={process.name}>{processNames.map((name) => <option key={name}>{name}</option>)}</select></Field>
                                <Field label="Operating rule"><select className={inputClass} name="operatingRule" defaultValue={process.operatingRule}>{rules.map((rule) => <option key={rule.value} value={rule.value}>{rule.label}</option>)}</select></Field>
                                <Field label="Minimum staff per day"><input className={inputClass} name="minStaffPerDay" type="number" min={1} max={100} defaultValue={process.minStaffPerDay} required /></Field>
                                <Field label="Minimum staff overrides" hint="Must be a JSON object."><textarea className={`${inputClass} min-h-20 resize-y font-mono text-[11px]`} name="minStaffOverrides" defaultValue={process.minStaffOverrides ? JSON.stringify(process.minStaffOverrides, null, 2) : ""} /></Field>
                                <div className="sm:col-span-2"><SubmitButton>Save process</SubmitButton></div>
                              </form>
                            </div></details>
                            <form action={deleteProcess.bind(null, process.id)}><button type="submit" className={dangerButtonClass}>Delete</button></form>
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#f0f2f3] pt-2.5"><span className="mr-1 text-[10px] font-medium text-[#929da3]">Assigned employees</span>{process.assignments.length ? process.assignments.map(({ employee }) => <Badge key={employee.id} tone={employee.active ? "green" : "neutral"}>{employee.name}{employee.active ? "" : " · inactive"}</Badge>) : <span className="text-[10px] text-[#a1aaaf]">No employees assigned</span>}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </details>
          </Card>
        ))}
      </div>
    </>
  );
}
