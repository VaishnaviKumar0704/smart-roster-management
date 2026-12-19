import { addAssignment, removeAssignment } from "@/app/actions";
import { Badge, Card, CardHeading, EmptyState, Feedback, inputClass, PageHeader, buttonClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import prisma from "@/lib/prisma";
import { connection } from "next/server";

function queryValue(value: string | string[] | undefined) { return Array.isArray(value) ? value[0] : value; }

export default async function AssignmentsPage({ searchParams }: PageProps<"/assignments">) {
  await connection();
  const [brands, params] = await Promise.all([
    prisma.brand.findMany({ orderBy: { name: "asc" } }),
    searchParams,
  ]);
  const selectedId = queryValue(params.brandId) ?? brands[0]?.id;
  const selectedBrand = brands.find((brand) => brand.id === selectedId);
  const processes = selectedBrand ? await prisma.process.findMany({
    where: { brandId: selectedBrand.id },
    include: {
      assignments: {
        include: { employee: { select: { id: true, name: true, active: true, pod: { select: { name: true } } } } },
        orderBy: { employee: { name: "asc" } },
      },
    },
    orderBy: { name: "asc" },
  }) : [];
  const employees = await prisma.employee.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, pod: { select: { name: true } } } });

  return (
    <>
      <PageHeader eyebrow="Coverage planning" title="Assignments" description="Choose a brand and balance employee coverage across its processes." action={<Badge tone="blue">{processes.length} processes</Badge>} />
      <Feedback error={queryValue(params.error)} notice={queryValue(params.notice)} />

      <Card className="mb-5">
        <CardHeading title="Select a brand" detail="Assignments are managed process by process." />
        <form method="get" className="flex flex-col gap-3 p-5 sm:flex-row sm:items-end sm:p-6">
          <label className="block w-full max-w-xl"><span className="mb-1.5 block text-[11px] font-semibold text-[#53616a]">Brand</span><select className={inputClass} name="brandId" defaultValue={selectedBrand?.id ?? ""} required><option value="" disabled>Choose a brand</option>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label>
          <button type="submit" className={buttonClass}>View processes</button>
        </form>
      </Card>

      {!selectedBrand ? <Card><EmptyState title="No brands available" detail="Add a brand and its processes before assigning employees." /></Card> : processes.length === 0 ? <Card><EmptyState title="This brand has no processes" detail="Add a process from the Brands & processes page, then return here to assign coverage." /></Card> : (
        <div className="space-y-3">
          {processes.map((process) => {
            const assignedIds = new Set(process.assignments.map(({ employee }) => employee.id));
            const unassigned = employees.filter((employee) => !assignedIds.has(employee.id));
            const belowMinimum = process.assignments.length < process.minStaffPerDay;
            return (
              <Card key={process.id}>
                <CardHeading title={process.name} detail={`${process.assignments.length} assigned · minimum ${process.minStaffPerDay} per day`} trailing={belowMinimum ? <Badge tone="amber">Below minimum by {process.minStaffPerDay - process.assignments.length}</Badge> : <Badge tone="green">Minimum covered</Badge>} />
                <div className="grid gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.72fr)] lg:p-6">
                  <div className="flex flex-wrap content-start gap-2">
                    {process.assignments.length === 0 ? <p className="text-xs text-[#919da3]">No employees assigned to this process yet.</p> : process.assignments.map((assignment) => (
                      <div key={assignment.id} className="flex items-center gap-2 rounded-xl border border-[#e8edef] bg-[#fbfcfc] px-3 py-2">
                        <div className="min-w-0"><div className="text-xs font-semibold text-[#3c4b52]">{assignment.employee.name}</div><div className="mt-0.5 text-[10px] text-[#94a0a6]">{assignment.employee.pod.name}{assignment.employee.active ? "" : " · inactive"}</div></div>
                        <form action={removeAssignment.bind(null, assignment.id, selectedBrand.id)}><button type="submit" aria-label={`Remove ${assignment.employee.name}`} className="ml-1 grid size-6 place-items-center rounded-full text-sm text-[#9aa4aa] hover:bg-[#fff0ef] hover:text-[#b64c45]">×</button></form>
                      </div>
                    ))}
                  </div>
                  <form action={addAssignment} className="flex flex-col gap-2 rounded-xl bg-[#f7f9f8] p-3 sm:flex-row sm:items-end">
                    <input type="hidden" name="brandId" value={selectedBrand.id} />
                    <input type="hidden" name="processId" value={process.id} />
                    <label className="block min-w-0 flex-1"><span className="mb-1.5 block text-[10px] font-semibold text-[#64727a]">Add employee</span><select className={inputClass} name="employeeId" defaultValue="" required disabled={unassigned.length === 0}><option value="" disabled>{unassigned.length ? "Choose an employee" : "Everyone is assigned"}</option>{unassigned.map((employee) => <option key={employee.id} value={employee.id}>{employee.name} · {employee.pod.name}</option>)}</select></label>
                    <SubmitButton className={buttonClass}>Assign</SubmitButton>
                  </form>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
