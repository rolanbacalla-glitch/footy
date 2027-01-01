export default function Loading() {
  return (
    <div
      className="min-h-screen bg-[#141518] p-4 sm:p-6 lg:pl-[92px]"
      aria-busy="true"
      aria-label="Loading Football Insights"
    >
      <div className="max-w-[1440px] mx-auto space-y-5 animate-pulse">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-7 w-48 rounded-lg bg-white/[0.08]" />
            <div className="h-3.5 w-64 rounded bg-white/[0.05]" />
          </div>
          <div className="h-11 w-44 rounded-full bg-white/[0.06]" />
        </div>
        <div className="h-[320px] rounded-[24px] bg-white/[0.04] border border-white/[0.06]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-36 rounded-[20px] bg-white/[0.04] border border-white/[0.06]"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
