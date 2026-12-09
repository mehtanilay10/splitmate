import { Skeleton } from '@/components/ui/skeleton'

export default function ExpensesLoading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-36" />

      {/* Filters card */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
        <div className="border-b border-border/70 bg-surface/50 px-5 py-4 sm:px-6">
          <Skeleton className="h-5 w-28" />
        </div>
        <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full rounded-lg" />
          ))}
        </div>
      </div>

      {/* Expenses table / mobile cards */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
        <div className="space-y-1.5 border-b border-border/70 bg-surface/50 px-5 py-4 sm:px-6">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-4 w-36" />
        </div>

        <div className="p-5 sm:p-6">
          {/* Mobile skeleton cards */}
          <div className="space-y-3 md:hidden">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="space-y-3 rounded-lg border border-border/70 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-36" />
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-3.5 w-16" />
                      <Skeleton className="h-4 w-4 rounded" />
                      <Skeleton className="h-3.5 w-24" />
                    </div>
                  </div>
                  <div className="space-y-1.5 text-right">
                    <Skeleton className="ml-auto h-4 w-20" />
                    <Skeleton className="ml-auto h-3 w-16" />
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-border/60 pt-2">
                  <div className="flex items-center gap-1.5">
                    <Skeleton className="h-4 w-4 rounded-full" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
            ))}
          </div>

          {/* Desktop skeleton table rows */}
          <div className="hidden divide-y divide-border/70 rounded-lg border border-border/70 md:block">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="grid grid-cols-6 items-center gap-4 px-4 py-3.5">
                <div className="space-y-1">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-16" />
                </div>
                <div className="flex items-center gap-2">
                  <Skeleton className="h-5 w-5 shrink-0 rounded" />
                  <Skeleton className="h-4 w-24" />
                </div>
                <Skeleton className="h-4 w-20" />
                <div className="flex items-center gap-2">
                  <Skeleton className="h-6 w-6 shrink-0 rounded-full" />
                  <Skeleton className="h-4 w-24" />
                </div>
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
