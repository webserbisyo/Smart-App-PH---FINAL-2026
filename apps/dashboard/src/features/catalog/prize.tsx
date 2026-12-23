import { Link } from '@tanstack/react-router';
import { ChevronRightIcon, GiftIcon } from 'lucide-react';
import { catalogWords } from '@smartapp/core';
import { useStampCard } from '@smartapp/data';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { cn } from 'cn';

/** The item members win with their stamps now, so the Menu can warn before it is hidden (T200). */
export function usePrizeItemId(): string | null {
  const { data: card } = useStampCard();
  if (!card || card.status === 'off' || card.reward.kind !== 'free_item') return null;
  return card.reward.itemId;
}

export function PrizeBadge({ className }: { className?: string | undefined }) {
  return (
    <Badge
      radius="full"
      className={cn(
        'gap-1 border-transparent bg-member-soft text-member-soft-foreground',
        className,
      )}
    >
      <GiftIcon aria-hidden="true" />
      {catalogWords.prizeBadge}
    </Badge>
  );
}

export function PrizeNotice() {
  return (
    <Link
      to="/members/stamp-card"
      className="flex min-h-14 items-center gap-3 rounded-xl bg-muted/60 px-3 py-2 transition-colors duration-base hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-member-soft text-member-soft-foreground">
        <GiftIcon aria-hidden="true" className="size-4.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold">{catalogWords.prizeNotice}</span>
        <span className="block text-sm text-muted-foreground">{catalogWords.prizeNoticeHint}</span>
      </span>
      <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}
