import { GiftIcon, StampIcon } from 'lucide-react';

/**
 * The card in small on Join (T259): the free stamps already sit in their slots and the prize waits at the end, so a
 * customer sees what joining gives. Decoration only: the lines beside it say the same in words.
 */
export function JoinSlots({ needed, free }: { needed: number; free: number }) {
  // One line up to 8 slots on a small phone, else even rows like the big card.
  const row = needed <= 8 ? 'grid-flow-col' : needed % 6 === 0 ? 'grid-cols-6' : 'grid-cols-5';
  return (
    <span aria-hidden="true" className={`grid w-full justify-start gap-1.5 ${row}`}>
      {Array.from({ length: needed }, (_, index) => (
        <span
          key={index}
          className={`flex size-8 items-center justify-center rounded-full text-sm font-semibold ${
            index < free
              ? 'border-2 border-dashed border-member bg-card text-card-foreground ring-4 ring-member/25'
              : 'bg-card/70 text-card-foreground'
          }`}
        >
          {index < free ? (
            <StampIcon className="size-4" />
          ) : index === needed - 1 ? (
            <GiftIcon className="size-4" />
          ) : (
            index + 1
          )}
        </span>
      ))}
    </span>
  );
}
