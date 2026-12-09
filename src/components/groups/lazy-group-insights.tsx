'use client'

import dynamic from 'next/dynamic'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { GroupInsightsProps } from './group-insights'

export function GroupInsightsSkeleton() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3.5 w-72" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-64 w-full rounded-lg" />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-3.5 w-60" />
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <div className="flex items-center justify-center lg:col-span-2">
              <Skeleton className="h-48 w-48 rounded-full" />
            </div>
            <div className="divide-y divide-border/70 lg:col-span-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
                >
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-4 w-20" />
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

const DynamicGroupInsights = dynamic<GroupInsightsProps>(
  () => import('./group-insights').then((mod) => mod.GroupInsights),
  {
    ssr: false,
    loading: () => <GroupInsightsSkeleton />,
  }
)

export function LazyGroupInsights(props: GroupInsightsProps) {
  return <DynamicGroupInsights {...props} />
}
