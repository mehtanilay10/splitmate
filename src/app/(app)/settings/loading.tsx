import { Skeleton } from '@/components/ui/skeleton'

export default function SettingsLoading() {
  return (
    <div className="max-w-3xl space-y-6">
      <Skeleton className="h-8 w-28" />

      {/* Profile */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
        <div className="space-y-1.5 border-b border-border/70 bg-surface/50 px-5 py-4 sm:px-6">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-4 w-48" />
        </div>
        <div className="space-y-6 p-5 sm:p-6">
          <div className="flex items-center gap-4">
            <Skeleton className="h-14 w-14 rounded-full" />
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3.5 w-48" />
            </div>
          </div>
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-9 w-28 rounded-lg" />
        </div>
      </div>

      {/* Account info */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
        <div className="space-y-1.5 border-b border-border/70 bg-surface/50 px-5 py-4 sm:px-6">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-52" />
        </div>
        <div className="space-y-3 p-5 sm:p-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center justify-between border-b border-border/60 py-2 last:border-b-0"
            >
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-4 w-36" />
            </div>
          ))}
        </div>
      </div>

      {/* Appearance */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
        <div className="space-y-1.5 border-b border-border/70 bg-surface/50 px-5 py-4 sm:px-6">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-4 w-52" />
        </div>
        <div className="flex items-center justify-between p-5 sm:p-6">
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-3.5 w-52" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-9 w-20" />
            <Skeleton className="h-9 w-20" />
          </div>
        </div>
      </div>

      {/* Data & Privacy */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
        <div className="space-y-1.5 border-b border-border/70 bg-surface/50 px-5 py-4 sm:px-6">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-64" />
        </div>
        <div className="space-y-4 p-5 sm:p-6">
          <Skeleton className="h-12 w-full rounded-lg" />
          <Skeleton className="h-12 w-full rounded-lg" />
          <Skeleton className="h-12 w-full rounded-lg" />
        </div>
      </div>

      {/* Session */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
        <div className="space-y-1.5 border-b border-border/70 bg-surface/50 px-5 py-4 sm:px-6">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-4 w-56" />
        </div>
        <div className="p-5 sm:p-6">
          <Skeleton className="h-10 w-28" />
        </div>
      </div>
    </div>
  )
}
