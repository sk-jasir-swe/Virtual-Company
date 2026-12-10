export default function OfficeLoading() {
  return (
    <div className="h-[100dvh] flex flex-col bg-paper-100 overflow-hidden">
      <div className="h-[52px] shrink-0 border-b border-paper-300 bg-white px-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-7 w-7 rounded bg-ink-900/15 animate-pulse" />
          <div className="h-4 w-32 rounded bg-paper-200 animate-pulse" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-7 w-20 rounded-md bg-paper-200 animate-pulse" />
          <div className="h-7 w-16 rounded-md bg-paper-200 animate-pulse" />
        </div>
      </div>
      <div className="flex-1 drafting-floor flex items-center justify-center p-4">
        <div className="rounded-lg border border-paper-300 bg-white px-6 py-4 text-xs font-mono text-ink-500 shadow-room">
          Opening floor plan...
        </div>
      </div>
    </div>
  );
}
