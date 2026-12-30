// Where each prize sits on the points bar. Prizes close to each other (or a tiny one beside a big one) would print over
// one another, so every mark keeps some room and the bar fills in step with the marks.
const ROOM = 13;

export interface LadderMark {
  id: string;
  points: number;
  // Percent of the bar.
  at: number;
}

export function ladderMarks(prizes: readonly { id: string; points: number }[]): LadderMark[] {
  const ladder = [...prizes].sort((a, b) => a.points - b.points);
  const top = ladder.at(-1)?.points ?? 1;
  let before = 0;
  return ladder.map((prize, i) => {
    const after = 100 - ROOM * (ladder.length - 1 - i);
    const at = Math.min(after, Math.max(before + ROOM, (prize.points / top) * 100));
    before = at;
    return { id: prize.id, points: prize.points, at };
  });
}

/** How far the bar is filled for this many points. */
export function placeOn(marks: readonly LadderMark[], points: number): number {
  let from = { points: 0, at: 0 };
  for (const mark of marks) {
    if (points < mark.points)
      return from.at + ((points - from.points) / (mark.points - from.points)) * (mark.at - from.at);
    from = mark;
  }
  return points > 0 ? 100 : 0;
}
