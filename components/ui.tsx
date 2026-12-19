import type { ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#6b9c84]">{eyebrow}</div>
        <h1 className="text-[27px] font-semibold tracking-[-0.04em] text-[#1c2b33] sm:text-[32px]">{title}</h1>
        <p className="mt-1.5 max-w-2xl text-[13px] leading-6 text-[#7c8991]">{description}</p>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-[#e7eaed] bg-white shadow-[0_3px_14px_rgba(31,52,61,0.035)] ${className}`}>{children}</section>;
}

export function CardHeading({ title, detail, trailing }: { title: string; detail?: string; trailing?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-b border-[#eef0f2] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <div><h2 className="text-sm font-semibold text-[#26353d]">{title}</h2>{detail ? <p className="mt-1 text-xs text-[#87939a]">{detail}</p> : null}</div>
      {trailing}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="block min-w-0"><span className="mb-1.5 block text-[11px] font-semibold text-[#53616a]">{label}</span>{children}{hint ? <span className="mt-1 block text-[10px] leading-4 text-[#96a0a6]">{hint}</span> : null}</label>;
}

export const inputClass = "w-full rounded-xl border border-[#dfe4e7] bg-white px-3 py-2.5 text-[13px] text-[#24333b] outline-none transition placeholder:text-[#a6afb5] focus:border-[#6eaa8b] focus:ring-3 focus:ring-[#e1f1e8]";
export const buttonClass = "inline-flex items-center justify-center rounded-xl bg-[#1e4545] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#28605a] disabled:cursor-not-allowed disabled:opacity-60";
export const secondaryButtonClass = "inline-flex items-center justify-center rounded-xl border border-[#dfe4e7] bg-white px-3 py-2 text-xs font-semibold text-[#52616a] transition hover:border-[#aac7b7] hover:text-[#28605a]";
export const dangerButtonClass = "inline-flex items-center justify-center rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-[#b64c45] transition hover:bg-[#fff0ef]";

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "green" | "amber" | "blue" | "red" }) {
  const tones = {
    neutral: "bg-[#f0f2f3] text-[#65737a]",
    green: "bg-[#e5f4eb] text-[#367450]",
    amber: "bg-[#fff3dc] text-[#9d6b15]",
    blue: "bg-[#e9f1fb] text-[#426b9b]",
    red: "bg-[#fff0ef] text-[#aa514a]",
  };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-semibold ${tones[tone]}`}>{children}</span>;
}

export function Feedback({ error, notice }: { error?: string; notice?: string }) {
  if (!error && !notice) return null;
  const isError = Boolean(error);
  return <div role={isError ? "alert" : "status"} className={`mb-5 rounded-xl border px-4 py-3 text-[13px] ${isError ? "border-[#f1cecb] bg-[#fff4f3] text-[#97443e]" : "border-[#cde8d8] bg-[#eff9f3] text-[#367450]"}`}>{error || notice}</div>;
}

export function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="px-5 py-10 text-center"><div className="mx-auto mb-3 grid size-10 place-items-center rounded-full bg-[#f1f5f3] text-lg text-[#729780]">· · ·</div><h3 className="text-sm font-semibold text-[#43515a]">{title}</h3><p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-[#8c989f]">{detail}</p></div>;
}

export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto">{children}</div>;
}

export const tableClass = "w-full min-w-[660px] border-collapse text-left text-xs";
export const thClass = "bg-[#fafbfb] px-5 py-3 text-[10px] font-bold uppercase tracking-[0.1em] text-[#87939a]";
export const tdClass = "border-t border-[#f0f2f3] px-5 py-3.5 align-middle text-[#52616a]";
