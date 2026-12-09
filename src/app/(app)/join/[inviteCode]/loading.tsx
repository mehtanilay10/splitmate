import { Skeleton } from '@/components/ui/skeleton'

export default function JoinGroupLoading() {
  return (
    <div className="mx-auto mt-10 max-w-md px-4">
      <div className="space-y-5 rounded-xl border border-border/80 bg-card p-6">
        <div className="space-y-2.5">
          <Skeleton className="h-10 w-10 rounded-lg" />
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-4 w-64" />
        </div>

        <div className="space-y-2 rounded-xl border border-border/80 bg-surface p-4">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-3.5 w-56" />
          <Skeleton className="h-3.5 w-24" />
        </div>

        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-11 w-full rounded-lg" />
      </div>
    </div>
  )
}
