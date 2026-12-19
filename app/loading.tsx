export default function Loading() {
  return (
    <div className="animate-pulse" aria-label="Loading workspace">
      <div className="mb-3 h-2.5 w-24 rounded-full bg-[#dbe8e0]" />
      <div className="h-8 w-52 rounded-lg bg-[#e7ebed]" />
      <div className="mt-3 h-3 w-72 max-w-full rounded-full bg-[#eceff0]" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="h-40 rounded-2xl border border-[#e7eaed] bg-white" />
        <div className="h-40 rounded-2xl border border-[#e7eaed] bg-white" />
        <div className="h-40 rounded-2xl border border-[#e7eaed] bg-white" />
      </div>
    </div>
  );
}
