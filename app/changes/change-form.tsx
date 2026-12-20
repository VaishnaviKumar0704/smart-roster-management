"use client";

import { useMemo, useState } from "react";
import { applyChange, previewChange } from "@/app/changes/actions";
import { Badge, buttonClass, Card, CardHeading, inputClass } from "@/components/ui";

type EmployeeOption = { id: string; name: string; podName: string };
type Request = { employeeId: string; fromDate: string; toDate: string; type: "LEAVE" | "COMP_OFF" };
type Result = Awaited<ReturnType<typeof previewChange>>;

export function ChangeForm({ employees }: { employees: EmployeeOption[] }) {
  const [employeeId, setEmployeeId] = useState(employees[0]?.id ?? "");
  const [fromDate, setFromDate] = useState("2027-01-12");
  const [toDate, setToDate] = useState("2027-01-13");
  const [type, setType] = useState<Request["type"]>("LEAVE");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const request = useMemo(() => ({ employeeId, fromDate, toDate, type }), [employeeId, fromDate, toDate, type]);
  const change = (fn: () => void) => { fn(); setResult(null); setError(""); setSuccess(""); };
  const preview = async () => { setBusy(true); setError(""); setSuccess(""); try { setResult(await previewChange(request)); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not preview this change."); } finally { setBusy(false); } };
  const apply = async () => { setBusy(true); setError(""); try { const applied = await applyChange(request); setSuccess(applied.applied ? `Approved and applied to ${applied.applied} ${applied.applied === 1 ? "day" : "days"}.` : "No new dates were applied because these days already have leave or comp-off."); setResult(null); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not apply this change."); } finally { setBusy(false); } };
  const newlyUncovered = result?.processDays.filter((day) => day.status === "NEWLY_UNCOVERED") ?? [];
  return <>
    <Card className="mb-5"><CardHeading title="Availability change" detail="Preview the saved roster impact before approving a leave or comp-off." />
      <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block"><span className="mb-1.5 block text-[11px] font-semibold text-[#53616a]">Employee</span><select className={inputClass} value={employeeId} onChange={(event) => change(() => setEmployeeId(event.target.value))} required>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name} · {employee.podName}</option>)}</select></label>
        <label className="block"><span className="mb-1.5 block text-[11px] font-semibold text-[#53616a]">From date</span><input className={inputClass} type="date" value={fromDate} onChange={(event) => change(() => setFromDate(event.target.value))} required /></label>
        <label className="block"><span className="mb-1.5 block text-[11px] font-semibold text-[#53616a]">To date</span><input className={inputClass} type="date" value={toDate} onChange={(event) => change(() => setToDate(event.target.value))} required /></label>
        <label className="block"><span className="mb-1.5 block text-[11px] font-semibold text-[#53616a]">Type</span><select className={inputClass} value={type} onChange={(event) => change(() => setType(event.target.value as Request["type"]))}><option value="LEAVE">Leave</option><option value="COMP_OFF">Comp-off</option></select></label>
        <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4"><button type="button" disabled={busy || !employeeId || !fromDate || !toDate} onClick={preview} className="inline-flex items-center justify-center rounded-xl border border-[#dfe4e7] bg-white px-4 py-2.5 text-xs font-semibold text-[#52616a] hover:border-[#aac7b7] disabled:opacity-60">{busy ? "Working…" : "Preview impact"}</button><button type="button" disabled={busy || !employeeId || !fromDate || !toDate} onClick={apply} className={buttonClass}>{busy ? "Applying…" : "Approve and apply"}</button></div>
        {error && <p role="alert" className="sm:col-span-2 lg:col-span-4 text-xs text-[#a24640]">{error}</p>}
        {success && <p role="status" className="sm:col-span-2 lg:col-span-4 rounded-xl bg-[#eff9f3] px-3 py-2 text-xs text-[#367450]">{success} <a href={`/validation?month=${fromDate.slice(0, 7)}`} className="font-semibold underline">Review validation</a></p>}
      </div>
    </Card>
    {result && <>
      <section className={`mb-4 rounded-2xl border px-5 py-4 ${newlyUncovered.length ? "border-[#f0d0cd] bg-[#fff4f3]" : "border-[#cfe6d8] bg-[#f0f9f3]"}`}><div className={`text-sm font-semibold ${newlyUncovered.length ? "text-[#9c4842]" : "text-[#36704b]"}`}>{newlyUncovered.length ? `${newlyUncovered.length} process-day${newlyUncovered.length === 1 ? "" : "s"} newly uncovered` : "No new coverage gaps"}</div><div className="mt-2 space-y-1 text-xs text-[#53616a]">{result.verdicts.map((verdict, index) => <p key={`${verdict.brandName}-${verdict.processName}-${index}`}>{verdict.message}</p>)}</div></section>
      {(result.createdIssues.length > 0 || result.resolvedIssues.length > 0) && <Card className="mb-4 p-4"><div className="flex flex-wrap gap-2"><Badge tone={result.createdIssues.some((issue) => issue.severity === "MANDATORY") ? "red" : "amber"}>{result.createdIssues.length} created issue{result.createdIssues.length === 1 ? "" : "s"}</Badge><Badge tone="green">{result.resolvedIssues.length} resolved issue{result.resolvedIssues.length === 1 ? "" : "s"}</Badge></div><div className="mt-3 grid gap-3 sm:grid-cols-2">{result.createdIssues.length > 0 && <ul className="list-disc space-y-1 pl-4 text-[11px] text-[#a24640]">{result.createdIssues.map((issue, index) => <li key={`${issue.code}-${issue.date}-${issue.employeeId}-${index}`}>{issue.message}</li>)}</ul>}{result.resolvedIssues.length > 0 && <ul className="list-disc space-y-1 pl-4 text-[11px] text-[#367450]">{result.resolvedIssues.map((issue, index) => <li key={`${issue.code}-${issue.date}-${issue.employeeId}-${index}`}>{issue.message}</li>)}</ul>}</div></Card>}
      <Card className="mb-4"><CardHeading title="Affected process-days" detail="Coverage is counted from employees marked WORKING in the saved roster." />{result.processDays.length ? <div className="overflow-x-auto"><table className="w-full min-w-[660px] border-collapse text-left text-xs"><thead><tr><th className="bg-[#fafbfb] px-4 py-3 text-[10px] font-bold uppercase text-[#87939a]">Brand / process</th><th className="bg-[#fafbfb] px-4 py-3 text-[10px] font-bold uppercase text-[#87939a]">Date</th><th className="bg-[#fafbfb] px-4 py-3 text-[10px] font-bold uppercase text-[#87939a]">Working / required</th><th className="bg-[#fafbfb] px-4 py-3 text-[10px] font-bold uppercase text-[#87939a]">Impact</th></tr></thead><tbody>{result.processDays.map((day, index) => <tr key={`${day.processId}-${day.date}-${index}`}><td className="border-t border-[#f0f2f3] px-4 py-3 text-[#52616a]">{day.brandName} · {day.processName}</td><td className="border-t border-[#f0f2f3] px-4 py-3 text-[#52616a]">{day.date}</td><td className="border-t border-[#f0f2f3] px-4 py-3 text-[#52616a]">{day.workingBefore} → {day.workingAfter} / {day.required}</td><td className="border-t border-[#f0f2f3] px-4 py-3"><Badge tone={day.status === "NEWLY_UNCOVERED" ? "red" : day.status === "ALREADY_UNCOVERED" ? "amber" : "green"}>{day.status.replaceAll("_", " ")}</Badge></td></tr>)}</tbody></table></div> : <div className="p-5 text-xs text-[#87939a]">No operating process-days are affected in this date range.</div>}</Card>
      {newlyUncovered.length > 0 && <Card><CardHeading title="Backup candidates" detail="Candidates are ranked by the validator, with its coverage suggestion." /><div className="space-y-3 p-4">{newlyUncovered.map((day) => <article key={`${day.processId}-${day.date}`} className="rounded-xl border border-[#f0d0cd] bg-[#fffafa] p-3"><h3 className="text-xs font-semibold text-[#9c4842]">{day.brandName} · {day.processName} · {day.date}</h3>{day.suggestion && <p className="mb-2 mt-1 text-[11px] text-[#7a6260]">{day.suggestion}</p>}{day.candidates.length ? <ul className="flex flex-wrap gap-2">{day.candidates.map((candidate) => <li key={candidate.employeeId} className="rounded-lg bg-white px-2.5 py-1.5 text-[10px] text-[#65737a]"><span className="font-semibold text-[#40514e]">{candidate.name}</span> · {candidate.samePod ? "same pod, " : ""}{candidate.note}</li>)}</ul> : <p className="text-[11px] text-[#87939a]">No active backup candidates.</p>}</article>)}</div></Card>}
    </>}
  </>;
}
