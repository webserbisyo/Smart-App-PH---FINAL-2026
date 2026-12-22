import type { OrderStage, OrderStatus, ShopKind } from '@smartapp/core';
import { ordersWords, statusStage } from '@smartapp/core';

export interface StageLook {
  dot: string;
  soft: string;
  text: string;
  border: string;
  ring: string;
}

// One colour per stage (decisions T56, T198): it says where an order is, never what a button does. Full class names, so Tailwind sees them.
export const STAGE_LOOK: Readonly<Record<OrderStage, StageLook>> = {
  new: {
    dot: 'bg-stage-new',
    soft: 'bg-stage-new-soft',
    text: 'text-stage-new-text',
    border: 'border-stage-new',
    ring: 'ring-stage-new',
  },
  preparing: {
    dot: 'bg-stage-preparing',
    soft: 'bg-stage-preparing-soft',
    text: 'text-stage-preparing-text',
    border: 'border-stage-preparing',
    ring: 'ring-stage-preparing',
  },
  ready: {
    dot: 'bg-stage-ready',
    soft: 'bg-stage-ready-soft',
    text: 'text-stage-ready-text',
    border: 'border-stage-ready',
    ring: 'ring-stage-ready',
  },
  out: {
    dot: 'bg-stage-out',
    soft: 'bg-stage-out-soft',
    text: 'text-stage-out-text',
    border: 'border-stage-out',
    ring: 'ring-stage-out',
  },
  done: {
    dot: 'bg-stage-done',
    soft: 'bg-stage-done-soft',
    text: 'text-stage-done-text',
    border: 'border-stage-done',
    ring: 'ring-stage-done',
  },
};

export function stageLabel(stage: OrderStage, kind: ShopKind): string {
  return stage === 'preparing' ? ordersWords.stages.preparing(kind) : ordersWords.stages[stage];
}

/** The stage word for a status, for toasts ("#012 moved to Ready"). */
export function statusStageLabel(status: OrderStatus, kind: ShopKind): string {
  const stage = statusStage(status);
  return stage ? stageLabel(stage, kind) : '';
}
