import { cn } from 'cn';

/** Smart App PH's own round picture: beside our lines in the Billing chat (T203) and in Activity (T226). */
export function SmartAppLogo({ className }: { className?: string | undefined }) {
  return (
    <img
      src="/brand/smartappph-mark-gradient.webp"
      alt=""
      className={cn('size-10 shrink-0 rounded-full bg-muted object-contain p-1.5', className)}
    />
  );
}
