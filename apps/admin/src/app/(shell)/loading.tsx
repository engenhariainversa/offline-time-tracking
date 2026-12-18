import { Skeleton } from '@repo/ui/components/skeleton';

/**
 * Loading state of every page inside the shell: the sidebar and navbar stay, the content shows its shape. The
 * navbar shows the nav section label until the page's <PageBar> mounts.
 */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
