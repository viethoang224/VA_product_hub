export default function Loading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Đang tải dữ liệu">
      {/* Header skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-2">
          <div className="h-7 w-56 rounded skeleton-shimmer" />
          <div className="h-4 w-80 max-w-full rounded skeleton-shimmer" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-28 rounded-md skeleton-shimmer" />
          <div className="h-9 w-36 rounded-md skeleton-shimmer" />
        </div>
      </div>

      {/* 4-col KPI strip skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="bg-surface border border-outline-variant rounded-md p-4 space-y-2.5"
          >
            <div className="h-3.5 w-28 rounded skeleton-shimmer" />
            <div className="h-7 w-20 rounded skeleton-shimmer" />
            <div className="h-3 w-36 rounded skeleton-shimmer" />
          </div>
        ))}
      </div>

      {/* Filter bar skeleton */}
      <div className="bg-surface border border-outline-variant rounded-md p-3.5 flex flex-wrap gap-3">
        <div className="h-9 flex-1 min-w-[200px] rounded-md skeleton-shimmer" />
        <div className="h-9 w-40 rounded-md skeleton-shimmer" />
        <div className="h-9 w-36 rounded-md skeleton-shimmer" />
      </div>

      {/* Main content table/list skeleton */}
      <div className="bg-surface border border-outline-variant rounded-md overflow-hidden">
        <div className="h-10 bg-surface-container-low border-b border-outline-variant px-5 flex items-center gap-4">
          <div className="h-3 w-24 rounded skeleton-shimmer" />
          <div className="h-3 w-32 rounded skeleton-shimmer" />
          <div className="h-3 w-20 rounded skeleton-shimmer ml-auto" />
        </div>
        <div className="divide-y divide-outline-variant">
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="px-5 py-3.5 flex items-center gap-4">
              <div className="w-10 h-10 rounded skeleton-shimmer shrink-0" />
              <div className="flex-1 space-y-1.5">
                <div className="h-4 w-52 max-w-full rounded skeleton-shimmer" />
                <div className="h-3 w-32 rounded skeleton-shimmer" />
              </div>
              <div className="hidden sm:block h-4 w-24 rounded skeleton-shimmer" />
              <div className="h-5 w-28 rounded-full skeleton-shimmer" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
