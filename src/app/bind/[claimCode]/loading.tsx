import { Skeleton } from '@/components/ui/skeleton'

export default function BindClaimLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md space-y-5 rounded-xl border border-border/80 bg-card p-6">
        <div className="space-y-2.5">
          <Skeleton className="h-10 w-10 rounded-lg" />
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-4 w-72" />
        </div>

        <div className="space-y-2 rounded-xl border border-border/80 bg-surface p-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-5 w-24 rounded-md" />
          </div>
          <Skeleton className="h-3.5 w-40" />
        </div>

        <Skeleton className="h-10 w-full rounded-lg" />
        <Skeleton className="h-11 w-full rounded-lg" />
      </div>
    </div>
  )
}
