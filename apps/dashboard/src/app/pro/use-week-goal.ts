import { addDays, weekdayOf } from '@smartapp/core';
import { useHomePeriod } from '@smartapp/data';
import { usePro } from './store.js';

/** One step of the goal: ₱1,000. */
export const GOAL_STEP = 100_000;

/** This week, Monday to Sunday, against the owner's goal (or the one we suggest, a little above last week). */
export function useWeekGoal(today: string) {
  const own = usePro((s) => s.weekGoal);
  const monday = addDays(today, -((weekdayOf(today) + 6) % 7));
  const week = useHomePeriod({ from: monday, to: today }, today).data;
  const last = useHomePeriod({ from: addDays(monday, -7), to: addDays(monday, -1) }, today).data;
  if (!week || !last) return null;
  const suggested = Math.max(
    GOAL_STEP,
    Math.ceil((last.money.sales * 1.08) / GOAL_STEP) * GOAL_STEP,
  );
  const goal = own ?? suggested;
  const sales = week.money.sales;
  // A good day beats the same day last week, so a quiet Monday is never judged against a Saturday.
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    // One day's data comes in hours, a longer week in days.
    const made = week.slots.filter((s) => s.date === date).reduce((sum, s) => sum + s.sales, 0);
    return {
      date,
      hit: made > (last.slots[i]?.sales ?? 0),
      over: date > today,
      now: date === today,
    };
  });
  return {
    goal,
    sales,
    days,
    left: Math.max(0, goal - sales),
    percent: Math.min(100, Math.round((sales / goal) * 100)),
    hits: days.filter((d) => d.hit).length,
    daysLeft: days.filter((d) => d.date >= today).length,
  };
}
