import { Skeleton } from '@/components/ui/skeleton'

export default function InsightsLoading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-32" />

      {/* Filters card placement */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
        <div className="border-b border-border/70 bg-surface/50 px-5 py-4 sm:px-6">
          <Skeleton className="h-5 w-36" />
        </div>
        <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-4">
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
      </div>

      {/* 4-KPI strip */}
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-2.5 bg-card p-5">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-3 w-36" />
          </div>
        ))}
      </div>

      {/* Monthly volume */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
        <div className="space-y-1.5 border-b border-border/70 bg-surface/50 px-5 py-4 sm:px-6">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-4 w-64" />
        </div>
        <div className="p-5 sm:p-6">
          <div className="flex h-72 items-end gap-3 border-b border-border/80 pb-3 pt-4">
            {[42, 68, 54, 88, 36, 74].map((h, i) => (
              <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                <Skeleton className="h-3 w-12" />
                <div className="flex w-full flex-1 items-end">
                  <Skeleton className="w-full rounded-t-md" style={{ height: `${h}%` }} />
                </div>
                <Skeleton className="h-3 w-8" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 1. By group */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
        <div className="space-y-1.5 border-b border-border/70 bg-surface/50 px-5 py-4 sm:px-6">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-4 w-56" />
        </div>
        <div className="grid grid-cols-1 gap-6 p-5 sm:p-6 lg:grid-cols-5">
          <div className="flex items-center justify-center lg:col-span-2">
            <Skeleton className="h-48 w-48 rounded-full" />
          </div>
          <div className="divide-y divide-border/70 lg:col-span-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-8 w-8 rounded-lg" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-40" />
                  </div>
                </div>
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 2. By participant */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
        <div className="space-y-1.5 border-b border-border/70 bg-surface/50 px-5 py-4 sm:px-6">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-64" />
        </div>
        <div className="grid grid-cols-1 gap-6 p-5 sm:p-6 lg:grid-cols-5">
          <Skeleton className="h-64 w-full rounded-lg lg:col-span-3" />
          <div className="divide-y divide-border/70 lg:col-span-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-8 w-8 rounded-full" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-3 w-36" />
                  </div>
                </div>
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 3. By category */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
        <div className="space-y-1.5 border-b border-border/70 bg-surface/50 px-5 py-4 sm:px-6">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-4 w-52" />
        </div>
        <div className="grid grid-cols-1 gap-6 p-5 sm:p-6 lg:grid-cols-5">
          <div className="flex items-center justify-center lg:col-span-2">
            <Skeleton className="h-48 w-48 rounded-full" />
          </div>
          <div className="divide-y divide-border/70 lg:col-span-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
                <div className="flex items-center gap-2.5">
                  <Skeleton className="h-2.5 w-2.5 rounded-full" />
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3 w-16" />
                </div>
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
