import { cn } from "@/lib/utils";

export function ProductCardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("animate-pulse", className)} aria-hidden="true">
      <div className="bg-ivory-muted aspect-[3/4] w-full" />
      <div className="mt-4 space-y-2">
        <div className="bg-ivory-muted h-3 w-1/3" />
        <div className="bg-ivory-muted h-4 w-4/5" />
        <div className="bg-ivory-muted h-4 w-1/4" />
      </div>
    </div>
  );
}
