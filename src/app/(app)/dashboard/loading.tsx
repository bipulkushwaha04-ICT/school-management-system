export default function DashboardLoading() {
  return (
    <div role="status" aria-live="polite" className="animate-pulse motion-reduce:animate-none">
      <span className="sr-only">Loading dashboard…</span>
      <div className="h-8 w-64 max-w-full rounded-lg bg-line/60" />
      <div className="mt-2 h-4 w-80 max-w-full rounded bg-line/40" />
      <div className="mt-6 grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="card p-4">
            <div className="h-3 w-24 rounded bg-line/50" />
            <div className="mt-3 h-7 w-20 rounded bg-line/60" />
            <div className="mt-2 h-3 w-28 rounded bg-line/40" />
          </div>
        ))}
      </div>
      <div className="card mt-4 space-y-3 p-5">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-9 rounded-lg bg-line/35" />
        ))}
      </div>
    </div>
  );
}
