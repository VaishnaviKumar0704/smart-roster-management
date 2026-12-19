"use client";

import { useEffect, useState } from "react";
import { previewEntryChange, saveEntryChange, unlockEntry } from "@/app/roster/actions";
import { Badge, buttonClass, secondaryButtonClass } from "@/components/ui";

type Status = "WORKING" | "WEEKLY_OFF" | "HOLIDAY" | "LEAVE" | "COMP_OFF";
type Issue = { severity: "MANDATORY" | "WARNING" | "PREFERENCE"; message: string };
const codes: Record<Status, string> = { WORKING: "W", WEEKLY_OFF: "O", HOLIDAY: "H", LEAVE: "L", COMP_OFF: "C" };
const tones: Record<Status, string> = { WORKING: "bg-[#e4f3e9] text-[#32704a]", WEEKLY_OFF: "bg-[#edf0f1] text-[#66747b]", HOLIDAY: "bg-[#fff0d3] text-[#96651d]", LEAVE: "bg-[#fde8e6] text-[#a24640]", COMP_OFF: "bg-[#e7f0fb] text-[#426b9b]" };

export function RosterCell({ employeeId, employeeName, date, month, status, locked, holiday, holidayName }: { employeeId: string; employeeName: string; date: string; month: string; status: Status | null; locked: boolean; holiday: boolean; holidayName?: string }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Status>(status ?? "WORKING");
  const [impact, setImpact] = useState<{ createdIssues: Issue[]; resolvedIssues: Issue[]; mandatoryBefore: number; mandatoryAfter: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const createdMandatory = impact?.createdIssues.filter((issue) => issue.severity === "MANDATORY") ?? [];
  useEffect(() => { if (!open || selected === status) return; let alive = true; previewEntryChange({ employeeId, date, month, newStatus: selected }).then((value) => { if (alive) setImpact(value); }).catch((reason: unknown) => { if (alive) setError(reason instanceof Error ? reason.message : "Could not preview this change."); }); return () => { alive = false; }; }, [open, selected, status, employeeId, date, month]);
  const close = () => { setOpen(false); setSelected(status ?? "WORKING"); setImpact(null); setError(""); };
  const save = async () => { setBusy(true); setError(""); try { await saveEntryChange({ employeeId, date, month, newStatus: selected }); setOpen(false); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save this change."); } finally { setBusy(false); } };
  const unlock = async () => { setBusy(true); setError(""); try { await unlockEntry(employeeId, date, month); setOpen(false); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not unlock this entry."); } finally { setBusy(false); } };
  return <>
    <button type="button" onClick={() => { setSelected(status ?? "WORKING"); setImpact(null); setOpen(true); }} aria-label={`Edit ${employeeName} on ${date}`} title={`${date}${status ? ` · ${status}` : " · no entry"}${locked ? " · locked" : ""}`} className={`relative mx-auto grid size-7 place-items-center rounded-lg font-bold ${status ? tones[status] : "text-[#d0d6d9] hover:bg-[#f1f5f3]"}`}>{status ? codes[status] : "·"}{locked ? <span className="absolute right-0 top-0 -translate-y-1/2 translate-x-1/2 text-[9px]" aria-label="Locked">🔒</span> : null}</button>
    {open && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17252acc] p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}><section role="dialog" aria-modal="true" aria-labelledby={`edit-title-${employeeId}-${date}`} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
      <div className="flex items-start justify-between gap-4"><div><h2 id={`edit-title-${employeeId}-${date}`} className="text-base font-semibold text-[#26363d]">Edit roster entry</h2><p className="mt-1 text-xs text-[#7c8991]">{employeeName} · {date}</p></div><button type="button" onClick={close} aria-label="Close dialog" className="text-lg text-[#87939a]">×</button></div>
      <div className="mt-5 grid gap-3"><div className="flex items-center gap-2 text-xs text-[#53616a]">Current status: {status ? <Badge>{status.replaceAll("_", " ")}</Badge> : <Badge>Not set</Badge>}{locked && <Badge tone="amber">🔒 Locked</Badge>}</div>
        <label className="block"><span className="mb-1.5 block text-[11px] font-semibold text-[#53616a]">New status</span><select className="w-full rounded-xl border border-[#dfe4e7] bg-white px-3 py-2.5 text-[13px]" value={selected} onChange={(event) => { setSelected(event.target.value as Status); setError(""); }}><option value="WORKING">Working</option><option value="WEEKLY_OFF">Weekly off</option><option value="LEAVE">Leave</option><option value="COMP_OFF">Comp-off</option>{holiday && <option value="HOLIDAY">Holiday</option>}</select>{holidayName && <span className="mt-1 block text-[10px] text-[#96651d]">Public holiday: {holidayName}</span>}</label>
        {selected !== status && <div className="rounded-xl border border-[#e7eaed] bg-[#fafbfb] p-3 text-xs"><div className="mb-2 font-semibold text-[#46565e]">Impact preview</div>{!impact ? <p className="text-[#87939a]">Checking validation…</p> : createdMandatory.length ? <div><p className="font-semibold text-[#aa514a]">Creates {createdMandatory.length} mandatory issues</p><ul className="mt-2 list-disc space-y-1 pl-4 text-[#a24640]">{createdMandatory.map((issue, index) => <li key={`${issue.message}-${index}`}>{issue.message}</li>)}</ul>{impact.resolvedIssues.length > 0 && <p className="mt-2 text-[#367450]">Resolves {impact.resolvedIssues.length} issues.</p>}</div> : impact.resolvedIssues.length ? <p className="text-[#367450]">Resolves {impact.resolvedIssues.length} issues. No new mandatory problems.</p> : impact.createdIssues.length ? <p className="text-[#367450]">No new mandatory problems. Adds {impact.createdIssues.length} warning or preference issues.</p> : <p className="text-[#367450]">No new problems.</p>}</div>}
        {error && <p role="alert" className="text-xs text-[#aa514a]">{error}</p>}
        {createdMandatory.length > 0 && <p className="rounded-lg bg-[#fff0ef] px-3 py-2 text-xs text-[#aa514a]">This change creates mandatory issues. You can still save it.</p>}
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-2">{locked && <button type="button" disabled={busy} onClick={unlock} className={secondaryButtonClass}>Unlock</button>}<button type="button" onClick={close} disabled={busy} className={secondaryButtonClass}>Cancel</button><button type="button" onClick={save} disabled={busy || selected === status || (selected !== status && !impact && !error)} className={buttonClass}>{busy ? "Saving…" : createdMandatory.length ? "Save anyway" : "Save"}</button></div>
    </section></div>}
  </>;
}
