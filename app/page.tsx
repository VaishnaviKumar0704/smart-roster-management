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

const rosterActions = [
  { href: "/roster", title: "Roster", description: "Generate, view and edit the monthly roster.", color: "from-[#a6d9bd] via-[#d0e9da] to-[#eff8f2]", icon: "▤" },
  { href: "/validation", title: "Validation", description: "Find coverage gaps before publishing", color: "from-[#e6b8b3] via-[#f3d7d3] to-[#fff4f3]", icon: "✓" },
  { href: "/changes", title: "Changes", description: "Preview and apply leave changes", color: "from-[#c2cee6] via-[#e0e7f4] to-[#f5f7fc]", icon: "↻" },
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
        <div className="space-y-4">
          {rosterActions.map((action) => <Link key={action.href} href={action.href} className="group block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6eaa8b]"><Card className="overflow-hidden transition group-hover:border-[#c8dfd1]"><div className={`h-1.5 bg-gradient-to-r ${action.color}`} /><div className="flex items-start gap-3 p-5 sm:p-6"><div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f2f6f4] text-lg text-[#4c7562]">{action.icon}</div><div><h2 className="text-sm font-semibold text-[#26363d]">{action.title}</h2><p className="mb-0 mt-1.5 text-xs leading-5 text-[#859198]">{action.description}</p></div></div></Card></Link>)}
        </div>
      </div>
    </>
  );
}
