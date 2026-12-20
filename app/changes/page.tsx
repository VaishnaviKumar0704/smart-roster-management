import { connection } from "next/server";
import Link from "next/link";
import { Badge, Card, CardHeading, EmptyState, PageHeader } from "@/components/ui";
import { ChangeForm } from "@/app/changes/change-form";
import prisma from "@/lib/prisma";

const dateOnly = (date: Date) => date.toISOString().slice(0, 10);
const dateLabel = (date: string) => {
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
};

export default async function ChangesPage() {
  await connection();
  const [employees, recentLeaves] = await Promise.all([
    prisma.employee.findMany({ where: { active: true }, include: { pod: { select: { name: true } } }, orderBy: { name: "asc" } }),
    prisma.leave.findMany({ include: { employee: { select: { name: true } } }, orderBy: [{ date: "desc" }, { id: "desc" }], take: 10 }),
  ]);
  return <>
    <PageHeader eyebrow="Roster updates" title="Availability changes" description="Preview how a new leave or comp-off affects saved process coverage, then apply it to the roster." action={<Link href="/roster" className="rounded-full"><Badge tone="blue">Open roster</Badge></Link>} />
    <ChangeForm employees={employees.map((employee) => ({ id: employee.id, name: employee.name, podName: employee.pod.name }))} />
    <Card><CardHeading title="Recently applied changes" detail="The latest 10 leave records, ordered by date." />{recentLeaves.length ? <div className="overflow-x-auto"><table className="w-full min-w-[600px] border-collapse text-left text-xs"><thead><tr><th className="bg-[#fafbfb] px-5 py-3 text-[10px] font-bold uppercase text-[#87939a]">Employee</th><th className="bg-[#fafbfb] px-5 py-3 text-[10px] font-bold uppercase text-[#87939a]">Date</th><th className="bg-[#fafbfb] px-5 py-3 text-[10px] font-bold uppercase text-[#87939a]">Type</th><th className="bg-[#fafbfb] px-5 py-3 text-[10px] font-bold uppercase text-[#87939a]">Status</th></tr></thead><tbody>{recentLeaves.map((leave) => <tr key={leave.id}><td className="border-t border-[#f0f2f3] px-5 py-3.5 text-[#52616a]">{leave.employee.name}</td><td className="border-t border-[#f0f2f3] px-5 py-3.5 text-[#52616a]">{dateLabel(dateOnly(leave.date))}</td><td className="border-t border-[#f0f2f3] px-5 py-3.5 text-[#52616a]">{leave.type === "COMP_OFF" ? "Comp-off" : "Leave"}</td><td className="border-t border-[#f0f2f3] px-5 py-3.5"><Badge tone={leave.status === "APPROVED" ? "green" : "amber"}>{leave.status}</Badge></td></tr>)}</tbody></table></div> : <EmptyState title="No applied changes yet" detail="Preview and apply an employee leave or comp-off to see it listed here." />}</Card>
  </>;
}
