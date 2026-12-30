import { pointsWords, type PointsCard } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Spinner } from '@smartapp/ui/components/spinner';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { PrizePic } from './prize-pic.js';

const W = pointsWords.choose;

export interface PrizeAsk {
  id: string;
  name: string;
  balance: number;
}

/** At the counter a member with points says which prize they want (T240); the ones they can't reach yet say how far. */
export function PrizePick({
  member,
  points,
  busy,
  onPick,
  onClose,
}: {
  member: PrizeAsk | null;
  points: PointsCard | null | undefined;
  busy: boolean;
  onPick: (member: PrizeAsk, prizeId: string) => void;
  onClose: () => void;
}) {
  return (
    <ResponsiveDialog
      open={member !== null && Boolean(points)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={W.title}
      description={member ? W.body(member.name, member.balance) : undefined}
    >
      <ul className="flex flex-col gap-2 pt-2 pb-1">
        {member
          ? points?.prizes.map((prize) => {
              const left = member.balance - prize.points;
              return (
                <li key={prize.id} className="flex items-center gap-3 rounded-2xl border p-3">
                  <PrizePic prize={prize} className={left < 0 ? 'opacity-50' : undefined} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="line-clamp-2 leading-snug font-bold">{prize.title}</span>
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {pointsWords.points(prize.points)}
                      {left >= 0 ? ` · ${W.left(left)}` : null}
                    </span>
                  </span>
                  {left >= 0 ? (
                    <Button
                      className="h-11 shrink-0 bg-member px-5 font-bold text-member-foreground hover:bg-member-hover"
                      disabled={busy}
                      aria-label={`${W.use} ${prize.title}`}
                      onClick={() => onPick(member, prize.id)}
                    >
                      {busy ? <Spinner /> : null}
                      {W.use}
                    </Button>
                  ) : (
                    <span className="shrink-0 text-sm font-semibold text-muted-foreground tabular-nums">
                      {W.short(-left)}
                    </span>
                  )}
                </li>
              );
            })
          : null}
      </ul>
    </ResponsiveDialog>
  );
}
