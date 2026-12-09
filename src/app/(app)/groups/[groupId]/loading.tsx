import { Skeleton } from '@/components/ui/skeleton'

export default function GroupDetailLoading() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2.5">
          <Skeleton className="h-3.5 w-36" />
          <div className="flex items-center gap-3.5">
            <Skeleton className="h-12 w-12 shrink-0 rounded-xl" />
            <div className="space-y-1.5">
              <Skeleton className="h-8 w-48" />
              <Skeleton className="h-3.5 w-64" />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-10 w-36" />
          <Skeleton className="h-10 w-36" />
          <Skeleton className="h-10 w-32" />
        </div>
      </div>

      {/* Group KPI strip */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-2 bg-card p-4 sm:p-5">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-7 w-24" />
          </div>
        ))}
      </div>

      {/* 5-tab bar */}
      <div className="flex gap-3 overflow-x-auto border-b border-border/80 pb-2">
        <Skeleton className="h-9 w-28 shrink-0" />
        <Skeleton className="h-9 w-24 shrink-0" />
        <Skeleton className="h-9 w-24 shrink-0" />
        <Skeleton className="h-9 w-24 shrink-0" />
        <Skeleton className="h-9 w-24 shrink-0" />
      </div>

      {/* Ledger entries card */}
      <div className="rounded-xl border border-border/80 bg-card">
        <div className="flex flex-col gap-3 border-b border-border/70 bg-surface/50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="space-y-1.5">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-64" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-10 w-32" />
            <Skeleton className="h-10 w-36" />
          </div>
        </div>
        <div className="space-y-3 p-4 sm:p-6">
          <div className="space-y-3 md:hidden">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="flex items-start gap-3.5 rounded-xl border border-border/80 bg-surface/50 p-4"
              >
                <Skeleton className="mt-0.5 h-9 w-9 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-start justify-between gap-4">
                    <Skeleton className="h-4 w-44" />
                    <Skeleton className="h-4 w-20" />
                  </div>
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-5 w-16 rounded-md" />
                    <Skeleton className="h-3.5 w-28" />
                  </div>
                  <Skeleton className="h-3 w-40" />
                </div>
              </div>
            ))}
          </div>
          <div className="hidden divide-y divide-border/70 rounded-lg border border-border/70 md:block">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="grid grid-cols-6 items-center gap-4 px-4 py-3.5">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-28" />
                <Skeleton className="ml-auto h-4 w-16" />
                <Skeleton className="ml-auto h-4 w-16" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
