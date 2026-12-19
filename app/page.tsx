import Link from "next/link";
import { connection } from "next/server";
import prisma from "@/lib/prisma";
import { Badge, Card, CardHeading, PageHeader } from "@/components/ui";

const destinations = [
  { href: "/employees", title: "Employees & pods", description: "Keep team details, pod membership, and leads current.", icon: "◉", color: "bg-[#e8f4ed] text-[#397451]" },
  { href: "/brands", title: "Brands & processes", description: "Set up the work and operating rules for each brand.", icon: "◇", color: "bg-[#edf1fb] text-[#5472a0]" },
  { href: "/assignments", title: "Assignments", description: "Balance process coverage across your employees.", icon: "⇄", color: "bg-[#fff4e6] text-[#a4752d]" },
  { href: "/calendar", title: "Calendar & leave", description: "Manage company holidays and employee time off.", icon: "▦", color: "bg-[#f3ecf7] text-[#846397]" },
];

export default async function Home() {
  await connection();
  const [employees, brands, processes, pods, holidays] = await Promise.all([
    prisma.employee.count(),
    prisma.brand.count(),
    prisma.process.count(),
    prisma.pod.count(),
    prisma.holiday.count(),
  ]);

  const metrics = [
    { label: "Employees", value: employees, change: "Team members", icon: "◉", tone: "#e9f4ed" },
    { label: "Brands", value: brands, change: "Active accounts", icon: "◇", tone: "#edf1fb" },
    { label: "Processes", value: processes, change: "Coverage areas", icon: "⌘", tone: "#fff4e6" },
    { label: "Pods", value: pods, change: "Team groups", icon: "▥", tone: "#f3ecf7" },
    { label: "Holidays", value: holidays, change: "Company dates", icon: "▦", tone: "#eaf2f7" },
  ];

  return (
    <>
      <PageHeader eyebrow="Team operations" title="Good morning" description="A clear view of the people and work behind your roster." action={<Badge tone="green">Workspace ready</Badge>} />
      <div className="mb-7 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {metrics.map((metric) => (
          <Card key={metric.label} className="p-4 sm:p-5">
            <div className="flex items-center justify-between"><span className="text-[11px] font-semibold text-[#839098]">{metric.label}</span><span className="grid size-8 place-items-center rounded-xl text-sm" style={{ backgroundColor: metric.tone }}>{metric.icon}</span></div>
            <div className="mt-4 text-[28px] font-semibold leading-none tracking-[-0.04em] text-[#23343c]">{metric.value}</div>
            <div className="mt-2 text-[10px] text-[#9aa4aa]">{metric.change}</div>
          </Card>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(260px,0.8fr)]">
        <Card>
          <CardHeading title="Your workspace" detail="Jump into a team management area." />
          <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5">
            {destinations.map((destination) => (
              <Link key={destination.href} href={destination.href} className="group flex gap-3 rounded-2xl border border-[#edf0f1] p-4 transition hover:border-[#c8dfd1] hover:bg-[#fbfdfb]">
                <span className={`grid size-10 shrink-0 place-items-center rounded-xl text-lg ${destination.color}`}>{destination.icon}</span>
                <span className="min-w-0"><span className="flex items-center gap-2 text-[13px] font-semibold text-[#2d3b43]">{destination.title}<span className="text-[#95a19f] transition group-hover:translate-x-1">→</span></span><span className="mt-1 block text-[11px] leading-5 text-[#89959b]">{destination.description}</span></span>
              </Link>
            ))}
          </div>
        </Card>
        <Card className="overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-[#a6d9bd] via-[#d0e9da] to-[#eff8f2]" />
          <div className="p-5 sm:p-6">
            <div className="mb-4 grid size-11 place-items-center rounded-2xl bg-[#eaf5ee] text-xl text-[#4c8a69]">✳</div>
            <h2 className="text-base font-semibold text-[#26363d]">Roster</h2>
            <p className="mt-2 text-xs leading-6 text-[#859198]">Once your teams, processes, and time off are in place, roster generation will bring daily coverage together here.</p>
            <div className="mt-5"><Badge>Coming soon</Badge></div>
          </div>
        </Card>
      </div>
    </>
  );
}
