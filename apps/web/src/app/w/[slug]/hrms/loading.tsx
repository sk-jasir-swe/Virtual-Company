export default function HrmsLoading() {
  return (
    <div className="min-h-[100dvh] bg-paper-100 flex flex-col">
      <div className="h-[56px] border-b border-paper-300 bg-white px-4 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-7 w-24 rounded-md bg-paper-200 animate-pulse" />
          <div className="h-5 w-40 rounded bg-paper-200 animate-pulse" />
        </div>
        <div className="h-7 w-20 rounded-md bg-paper-200 animate-pulse" />
      </div>
      <div className="flex-1 mx-auto w-full max-w-[1680px] px-4 sm:px-6 py-6 grid md:grid-cols-12 gap-6">
        <div className="md:col-span-3 xl:col-span-2 space-y-2">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="h-9 rounded-md bg-white border border-paper-200 animate-pulse" />
          ))}
        </div>
        <div className="md:col-span-9 xl:col-span-10 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="h-24 rounded-lg bg-white border border-paper-200 animate-pulse" />
            ))}
          </div>
          <div className="h-72 rounded-lg bg-white border border-paper-200 animate-pulse" />
        </div>
      </div>
    </div>
  );
}
