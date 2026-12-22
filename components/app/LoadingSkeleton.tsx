import { Skeleton } from '@/components/ui/skeleton';

export function LoadingSkeleton() {
  return (
    <div className="space-y-4 p-4">
      <Skeleton className="h-28 w-full rounded-[24px]" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-24 rounded-[20px]" />
        <Skeleton className="h-24 rounded-[20px]" />
      </div>
      <Skeleton className="h-36 w-full rounded-[22px]" />
      <Skeleton className="h-36 w-full rounded-[22px]" />
    </div>
  );
}
