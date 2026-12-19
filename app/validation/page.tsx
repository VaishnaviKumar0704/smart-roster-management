import { connection } from "next/server";
import Link from "next/link";
import { Badge, Card, CardHeading, EmptyState, Field, inputClass, PageHeader } from "@/components/ui";
import prisma from "@/lib/prisma";
import { validateRoster, type ValidationIssue, type ValidationSeverity } from "@/lib/roster/validator";

type SearchParams = Promise<{ month?: string | string[] }>;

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

function dateLabel(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${day} ${months[month - 1]} ${year}`;
}

function monthLabel(year: number, month: number) {
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(monthStart(year, month - 1));
}

const severityOrder: ValidationSeverity[] = ["MANDATORY", "WARNING", "PREFERENCE"];
const severityStyle: Record<ValidationSeverity, { label: string; badge: "red" | "amber" | "blue"; border: string }> = {
  MANDATORY: { label: "Mandatory", badge: "red", border: "border-l-[#c85c52]" },
  WARNING: { label: "Warning", badge: "amber", border: "border-l-[#d49a3a]" },
  PREFERENCE: { label: "Preference", badge: "blue", border: "border-l-[#6286b4]" },
};

function groupedIssues(issues: ValidationIssue[]) {
  const groups = new Map<ValidationSeverity, Map<string, Map<string, ValidationIssue[]>>>();
  for (const issue of issues) {
    const brands = groups.get(issue.severity) ?? new Map<string, Map<string, ValidationIssue[]>>();
    const brandName = issue.brandName ?? "Team-wide";
    const processes = brands.get(brandName) ?? new Map<string, ValidationIssue[]>();
    const processName = issue.processName ?? (issue.employeeId ? "Employee schedule" : issue.code.replaceAll("_", " "));
    processes.set(processName, [...(processes.get(processName) ?? []), issue]);
    brands.set(brandName, processes);
    groups.set(issue.severity, brands);
  }
  return groups;
}

export default async function ValidationPage({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const params = await searchParams;
  const { year, month, value } = selectedMonth(first(params.month));
  const start = monthStart(year, month - 1);
  const end = monthStart(year, month);
  const [employees, assignments, processes, holidays, leaves, entries] = await Promise.all([
    prisma.employee.findMany({ select: { id: true, name: true, podId: true, weeklyOffPreference: true, active: true } }),
    prisma.assignment.findMany({ select: { employeeId: true, processId: true } }),
    prisma.process.findMany({ include: { brand: { select: { name: true } } }, orderBy: { name: "asc" } }),
    prisma.holiday.findMany({ where: { date: { gte: start, lt: end } }, select: { date: true } }),
    prisma.leave.findMany({ where: { date: { gte: start, lt: end } }, select: { employeeId: true, date: true, type: true, status: true } }),
    prisma.rosterEntry.findMany({ where: { date: { gte: start, lt: end } }, select: { employeeId: true, date: true, status: true } }),
  ]);

  const result = entries.length ? validateRoster({
    year,
    month,
    employees,
    assignments,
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
    entries: entries.map((entry) => ({ employeeId: entry.employeeId, date: dateOnly(entry.date), status: entry.status })),
  }) : null;

  return (
    <>
      <PageHeader eyebrow="Roster quality" title="Validation" description="Check saved roster entries against coverage, leave, rest, and employee preference rules." action={<Link href={`/roster?month=${value}`} className="text-xs font-semibold text-[#46735f] hover:text-[#285c4a]">Open roster →</Link>} />

      <Card className="mb-5">
        <CardHeading title="Choose a month" detail="Validation checks the saved roster entries for this month." />
        <form method="get" className="flex flex-col gap-3 p-5 sm:flex-row sm:items-end sm:p-6">
          <Field label="Roster month"><input className={inputClass} type="month" name="month" defaultValue={value} required /></Field>
          <button className="inline-flex items-center justify-center rounded-xl bg-[#1e4545] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#28605a]" type="submit">Validate month</button>
        </form>
      </Card>

      {!result ? <Card><EmptyState title="No roster entries for this month" detail="Generate a roster first, then return here to review its coverage and readiness." /><div className="pb-7 text-center"><Link href={`/roster?month=${value}`} className="inline-flex rounded-xl bg-[#1e4545] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#28605a]">Go to roster</Link></div></Card> : (
        <>
          <div className={`mb-5 flex flex-col gap-3 rounded-2xl border px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${result.summary.readyToPublish ? "border-[#cfe6d8] bg-[#f0f9f3]" : "border-[#f0d0cd] bg-[#fff4f3]"}`}>
            <div className="flex items-center gap-3"><span className={`grid size-9 place-items-center rounded-xl text-lg font-bold ${result.summary.readyToPublish ? "bg-[#dff1e5] text-[#397450]" : "bg-[#fbe4e2] text-[#a64740]"}`}>{result.summary.readyToPublish ? "✓" : "!"}</span><div><div className={`text-sm font-semibold ${result.summary.readyToPublish ? "text-[#36704b]" : "text-[#9c4842]"}`}>{result.summary.readyToPublish ? "Ready to publish" : `${result.summary.mandatory} mandatory issues to fix`}</div><div className="mt-1 text-[11px] text-[#828f95]">{monthLabel(year, month)} · {entries.length} saved roster entries</div></div></div>
            <Badge tone={result.summary.readyToPublish ? "green" : "red"}>{result.summary.readyToPublish ? "Publish ready" : "Needs attention"}</Badge>
          </div>

          <div className="mb-5 grid gap-3 sm:grid-cols-3">
            <Card className="p-5"><div className="text-[11px] font-semibold text-[#839098]">Mandatory</div><div className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#a84d46]">{result.summary.mandatory}</div><p className="mb-0 mt-1 text-[10px] text-[#939ea4]">Must be resolved before publishing</p></Card>
            <Card className="p-5"><div className="text-[11px] font-semibold text-[#839098]">Warnings</div><div className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#a27628]">{result.summary.warning}</div><p className="mb-0 mt-1 text-[10px] text-[#939ea4]">Coverage risks to review</p></Card>
            <Card className="p-5"><div className="text-[11px] font-semibold text-[#839098]">Preferences</div><div className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#5375a0]">{result.summary.preference}</div><p className="mb-0 mt-1 text-[10px] text-[#939ea4]">Employee preferences not met</p></Card>
          </div>

          {result.issues.length === 0 ? <Card><EmptyState title="No validation issues" detail="The saved roster meets coverage, leave, weekly-rest, and preference checks." /></Card> : (
            <div className="space-y-5">
              {severityOrder.map((severity) => {
                const brands = groupedIssues(result.issues).get(severity);
                if (!brands) return null;
                const style = severityStyle[severity];
                return <section key={severity}>
                  <div className="mb-3 flex items-center gap-2"><h2 className="text-sm font-semibold text-[#33434b]">{style.label} issues</h2><Badge tone={style.badge}>{result.summary[severity === "MANDATORY" ? "mandatory" : severity === "WARNING" ? "warning" : "preference"]}</Badge></div>
                  <div className="space-y-3">{[...brands.entries()].map(([brandName, processGroups]) => <Card key={brandName}>
                    <CardHeading title={brandName} />
                    <div className="space-y-4 p-4 sm:p-5">{[...processGroups.entries()].map(([processName, issues]) => <div key={processName}>
                      <h3 className="mb-2 text-xs font-semibold text-[#48585f]">{processName}</h3>
                      <div className="space-y-2">{issues.map((issue, index) => <article key={`${issue.code}-${issue.date ?? "none"}-${issue.employeeId ?? ""}-${index}`} className={`rounded-xl border border-[#e9edef] border-l-4 bg-white p-3.5 ${style.border}`}>
                        <div className="flex flex-wrap items-start justify-between gap-2"><div><div className="text-xs font-semibold leading-5 text-[#34434b]">{issue.message}</div><div className="mt-1 text-[9px] font-bold uppercase tracking-[0.12em] text-[#98a2a7]">{issue.code.replaceAll("_", " ")}{issue.date ? ` · ${dateLabel(issue.date)}` : ""}</div></div>{issue.date ? <Badge>{dateLabel(issue.date)}</Badge> : null}</div>
                        {issue.suggestion ? <p className="mb-0 mt-3 text-[11px] leading-5 text-[#62716f]"><span className="font-semibold text-[#50645b]">Suggestion:</span> {issue.suggestion}</p> : null}
                        {issue.candidates?.length ? <div className="mt-3 border-t border-[#eef0f1] pt-3"><div className="mb-2 text-[10px] font-semibold text-[#68767c]">Potential cover</div><ul className="flex flex-wrap gap-2">{issue.candidates.map((candidate) => <li key={candidate.employeeId} className="rounded-lg bg-[#f6f8f7] px-2.5 py-1.5 text-[10px] text-[#65737a]"><span className="font-semibold text-[#40514e]">{candidate.name}</span><span className="ml-1.5">· {candidate.note}</span></li>)}</ul></div> : null}
                      </article>)}</div>
                    </div>)}</div>
                  </Card>)}</div>
                </section>;
              })}
            </div>
          )}
        </>
      )}
    </>
  );
}
