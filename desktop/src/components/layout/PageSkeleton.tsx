import { Skeleton } from "@/components/ui/skeleton";

/**
 * Dashboard skeleton placeholder matching the Hybrid Bento (7/5) + Split-Pane (8/4) geometry.
 */
export function DashboardSkeleton() {
  return (
    <div className="space-y-5 @md/main:space-y-6 animate-in fade-in-0 duration-200">
      {/* Row 1: Asymmetric Bento Hero Grid */}
      <div className="grid grid-cols-1 @4xl/main:grid-cols-12 gap-4 @md/main:gap-5">
        <div className="@4xl/main:col-span-7 rounded-3xl border border-border bg-card p-4 @sm/main:p-5 @2xl/main:p-6 space-y-5 @md/main:space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Skeleton className="h-6 w-36 rounded-full" />
            <Skeleton className="h-8 w-44 rounded-full" />
          </div>
          <Skeleton className="h-10 w-60 max-w-full" />
          <div className="flex items-end justify-between gap-4">
            <div className="grid grid-cols-1 @sm/main:grid-cols-2 @2xl/main:flex gap-2.5">
              <Skeleton className="h-14 w-36 rounded-2xl" />
              <Skeleton className="h-14 w-36 rounded-2xl" />
            </div>
            <Skeleton className="hidden @xl/main:block h-14 w-44 rounded-xl" />
          </div>
        </div>

        <div className="@4xl/main:col-span-5 flex flex-col gap-3.5 @md/main:gap-4">
          <div className="grid grid-cols-1 @md/main:grid-cols-2 gap-3.5 @md/main:gap-4 flex-1">
            <Skeleton className="h-32 w-full rounded-2xl" />
            <Skeleton className="h-32 w-full rounded-2xl" />
          </div>
          <Skeleton className="h-20 w-full rounded-2xl" />
        </div>
      </div>

      {/* Row 2: Split-Pane (8 cols main + 4 cols rail) */}
      <div className="grid grid-cols-1 @4xl/main:grid-cols-12 gap-5 @md/main:gap-6">
        <div className="@4xl/main:col-span-8 space-y-5 @md/main:space-y-6">
          <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <Skeleton className="h-5 w-52" />
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
          <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
            <Skeleton className="h-5 w-48" />
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded-xl" />
            ))}
          </div>
        </div>

        <div className="@4xl/main:col-span-4 space-y-5 @md/main:space-y-6">
          <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
            <Skeleton className="h-5 w-36" />
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full rounded-2xl" />
            ))}
          </div>
          <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
            <Skeleton className="h-5 w-28" />
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
