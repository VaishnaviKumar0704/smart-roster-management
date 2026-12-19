import { connection } from "next/server";
import { Badge, Card, CardHeading, EmptyState, inputClass, PageHeader, TableWrap, tableClass, tdClass, thClass } from "@/components/ui";
import prisma from "@/lib/prisma";
import { buildOperatingCalendar } from "@/lib/roster/rules";

type SearchParams = Promise<{ month?: string | string[]; processId?: string | string[] }>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function monthParts(value: string | undefined) {
  const match = /^(\d{4})-(\d{2})$/.exec(value ?? "");
  if (!match) return { year: 2027, month: 1, value: "2027-01" };
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 1 || year > 9999 || month < 1 || month > 12) {
    return { year: 2027, month: 1, value: "2027-01" };
  }
  return { year, month, value: `${match[1]}-${match[2]}` };
}

function utcMonthStart(year: number, zeroBasedMonth: number) {
  const start = new Date(0);
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCFullYear(year, zeroBasedMonth, 1);
  return start;
}

function toDateOnly(date: Date) {
  return date.toISOString().slice(0, 10);
}

function monthLabel(year: number, month: number) {
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(utcMonthStart(year, month - 1));
}

export default async function RulesPage({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const params = await searchParams;
  const { year, month, value: monthValue } = monthParts(first(params.month));
  const [brands, holidays] = await Promise.all([
    prisma.brand.findMany({
      include: { processes: { orderBy: { name: "asc" } } },
      orderBy: { name: "asc" },
    }),
    prisma.holiday.findMany({
      where: {
        date: { gte: utcMonthStart(year, month - 1), lt: utcMonthStart(year, month) },
      },
      orderBy: { date: "asc" },
    }),
  ]);
  const allProcesses = brands.flatMap((brand) => brand.processes.map((process) => ({ ...process, brandName: brand.name })));
  const requestedProcessId = first(params.processId);
  const selectedProcess = allProcesses.find((process) => process.id === requestedProcessId) ?? allProcesses[0];
  const holidayNames = new Map(holidays.map((holiday) => [toDateOnly(holiday.date), holiday.name]));
  const holidaySet = new Set(holidayNames.keys());
  const days = selectedProcess ? buildOperatingCalendar(selectedProcess, year, month, holidaySet) : [];
  const operatingCount = days.filter((day) => day.operating).length;

  return (
    <>
      <PageHeader
        eyebrow="Policy preview"
        title="Operating rules"
        description="Preview process operating days and staffing minimums against the company holiday calendar."
        action={selectedProcess ? <Badge tone="blue">{operatingCount} operating days</Badge> : undefined}
      />

      <Card className="mb-5">
        <CardHeading title="Choose a process and month" detail="Processes are grouped by brand. The preview uses date-only values and UTC weekdays." />
        <form method="get" className="grid gap-4 p-5 sm:grid-cols-[minmax(180px,0.7fr)_minmax(260px,1.3fr)_auto] sm:items-end sm:p-6">
          <label className="block"><span className="mb-1.5 block text-[11px] font-semibold text-[#53616a]">Month</span><input className={inputClass} type="month" name="month" value={monthValue} /></label>
          <label className="block"><span className="mb-1.5 block text-[11px] font-semibold text-[#53616a]">Process</span><select className={inputClass} name="processId" defaultValue={selectedProcess?.id ?? ""} required><option value="" disabled>Choose a process</option>{brands.map((brand) => brand.processes.length > 0 ? <optgroup key={brand.id} label={brand.name}>{brand.processes.map((process) => <option key={process.id} value={process.id}>{process.name}</option>)}</optgroup> : null)}</select></label>
          <button className="inline-flex items-center justify-center rounded-xl bg-[#1e4545] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#28605a]" type="submit">Preview month</button>
        </form>
      </Card>

      {!selectedProcess ? <Card><EmptyState title="No processes to preview" detail="Add a brand and at least one process from Brands & processes, then return here." /></Card> : (
        <Card>
          <CardHeading
            title={`${selectedProcess.brandName} · ${selectedProcess.name}`}
            detail={`${monthLabel(year, month)} · ${selectedProcess.operatingRule.replaceAll("_", " ")}`}
            trailing={<Badge>Base minimum {selectedProcess.minStaffPerDay} / day</Badge>}
          />
          <TableWrap><table className={tableClass}>
            <thead><tr><th className={thClass}>Date</th><th className={thClass}>Weekday</th><th className={thClass}>Operating</th><th className={thClass}>Required staff</th><th className={thClass}>Calendar note</th></tr></thead>
            <tbody>{days.map((day) => {
              const holidayName = holidayNames.get(day.date);
              return <tr key={day.date} className={holidayName ? "bg-[#fff9ee]" : undefined}>
                <td className={`${tdClass} font-medium text-[#34434b]`}>{day.date}</td>
                <td className={tdClass}>{day.weekday}</td>
                <td className={tdClass}><Badge tone={day.operating ? "green" : "neutral"}>{day.operating ? "Yes" : "No"}</Badge></td>
                <td className={`${tdClass} font-semibold text-[#34434b]`}>{day.requiredStaff}</td>
                <td className={tdClass}>{holidayName ? <Badge tone="amber">{holidayName}</Badge> : <span className="text-[#a0a9ae]">—</span>}</td>
              </tr>;
            })}</tbody>
          </table></TableWrap>
        </Card>
      )}
    </>
  );
}
