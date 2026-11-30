import { cn } from '@/lib/cn';

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('esqueleto rounded-lg bg-marino-100', className)} />;
}
