export default function OfficeLoading() {
  return (
    <div className="h-[100dvh] flex flex-col bg-paper-100 overflow-hidden">
      <div className="h-[52px] shrink-0 border-b border-paper-300 bg-white px-4 flex items-center justify-between animate-pulse">
        <div className="flex items-center gap-2.5">
          <div className="h-7 w-7 rounded bg-ink-900/15" />
          <div className="h-4 w-32 rounded bg-paper-200" />
          <div className="h-5 w-16 rounded bg-paper-100 hidden md:block" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-7 w-24 rounded-md bg-paper-100 hidden sm:block" />
          <div className="h-7 w-20 rounded-md bg-paper-200" />
          <div className="h-7 w-7 rounded-full bg-paper-200" />
        </div>
      </div>
      <div className="flex-1 drafting-floor p-4 sm:p-6 flex flex-col gap-4">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 flex-1 animate-pulse max-w-6xl w-full mx-auto">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="rounded-lg border border-paper-300 bg-white/70 p-4 flex flex-col justify-between"
            >
              <div className="h-4 w-28 rounded bg-paper-200" />
              <div className="h-3 w-20 rounded bg-paper-100" />
            </div>
          ))}
        </div>
      </div>
      <div className="h-[56px] shrink-0 border-t border-paper-300 bg-white px-4 flex items-center justify-between animate-pulse">
        <div className="h-4 w-36 rounded bg-paper-200" />
        <div className="flex items-center gap-2">
          <div className="h-8 w-20 rounded-md bg-paper-200" />
          <div className="h-8 w-20 rounded-md bg-paper-100" />
        </div>
      </div>
    </div>
  );
}
