import type { WeekView } from '@smartapp/core';
import { GoalRing } from '@/app/sales/goal-ring';
import { KitSection } from './kit-section.js';

const GOAL = 230_000_00;
const RINGS = [
  { percent: 29, sales: 68_992_00 },
  { percent: 84, sales: 193_200_00 },
  { percent: 100, sales: 241_500_00 },
] as const;

function viewOf({ percent, sales }: (typeof RINGS)[number]): WeekView {
  const toGo = Math.max(0, GOAL - sales);
  return { goal: GOAL, sales, toGo, percent, daysLeft: 2, aDay: null, hits: 0, days: [] };
}

/** The parts of the Sales page that Home shares (T233). */
export function SalesPrimitiveSections() {
  return (
    <KitSection
      title="This week's goal (T233)"
      library="composition of DiceUI Circular Progress"
      path="apps/dashboard/src/app/sales/goal-ring.tsx"
      usedIn="Sales, Overview and Home: how far this week is; green once the goal is reached"
    >
      <div className="flex flex-wrap items-center gap-6">
        {RINGS.map((ring) => (
          <GoalRing key={ring.percent} view={viewOf(ring)} size={120} thickness={12}>
            <span className="text-xl font-extrabold tabular-nums">{ring.percent}%</span>
          </GoalRing>
        ))}
      </div>
    </KitSection>
  );
}
