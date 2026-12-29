import { useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  AnswerAskInput,
  Ask,
  AskInput,
  GiveLaterInput,
  MoneySentInput,
  PinYesInput,
  ReturnItemsInput,
} from '@smartapp/core';
import { useAdapters } from '../../adapters/index';
import type { OwnerAsksAdapter } from '../../adapters/types';
import { ownerHomeQk } from '../owner-home/qk';
import { ownerMembersQk } from '../owner-members/qk';
import { ownerOrdersQk } from '../owner-orders/qk';
import { ownerTeamQk } from '../owner-team/qk';
import { useSameSend, type SameSend } from '../same-send';
import { ownerAsksQk } from './qk';

/** A question changed: the lists of both sides, and the order it is about, are read again. */
function useAskChange<I>(send: (asks: OwnerAsksAdapter, input: I) => Promise<Ask>) {
  const { ownerAsks } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: I) => send(ownerAsks, input),
    onSuccess: (ask) => qc.setQueryData(ownerAsksQk.one(ask.id), ask),
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ownerAsksQk.waiting() }),
        qc.invalidateQueries({ queryKey: ownerOrdersQk.all }),
        qc.invalidateQueries({ queryKey: ownerTeamQk.all }),
      ]),
  });
}

export const useAnswerAsk = () =>
  useAskChange((asks, input: AnswerAskInput & { id: string }) => asks.answer(input));
export const usePinYes = () =>
  useAskChange((asks, input: PinYesInput & { id: string }) => asks.pinYes(input));
export const useStopAsk = () => useAskChange((asks, input: { id: string }) => asks.stop(input));
export const useGiveLater = () =>
  useAskChange((asks, input: GiveLaterInput & { id: string }) => asks.later(input));

/** "Can I give this back?" The same question sent again after a lost answer is asked once. */
export function useAskForYes() {
  const sameSend = useSameSend();
  return useAskChange((asks, input: AskInput) =>
    sameSend(JSON.stringify(input), (requestKey) => asks.ask({ ...input, requestKey })),
  );
}

/** Money left the shop: every number it is part of is read again. */
function useMoneyOut<I, O>(
  send: (asks: OwnerAsksAdapter, input: I, sameSend: SameSend) => Promise<O>,
) {
  const { ownerAsks } = useAdapters();
  const qc = useQueryClient();
  const sameSend = useSameSend();
  return useMutation({
    mutationFn: (input: I) => send(ownerAsks, input, sameSend),
    onSettled: () =>
      Promise.all(
        [
          ownerAsksQk.all,
          ownerOrdersQk.all,
          ownerHomeQk.all,
          ownerMembersQk.all,
          ownerTeamQk.all,
        ].map((queryKey) => qc.invalidateQueries({ queryKey })),
      ),
  });
}

/** The money goes now, with the yes. */
export const useYesNow = () =>
  useMoneyOut((asks, { id }: { id: string }, sameSend) =>
    sameSend(id, (requestKey) => asks.use({ id, requestKey })),
  );

/** "I sent it": money that was promised for later. */
export const useMoneySent = () =>
  useMoneyOut((asks, input: MoneySentInput & { id: string }, sameSend) =>
    sameSend(input.id, (requestKey) => asks.sent({ ...input, requestKey })),
  );

/** Money back for items, given alone. `alreadyBack` is what the order shows as back: the same item again later is another one. */
export const useReturnItems = () =>
  useMoneyOut(
    (
      asks,
      { alreadyBack, ...input }: ReturnItemsInput & { orderId: string; alreadyBack: number },
      sameSend,
    ) =>
      sameSend(`${alreadyBack} ${JSON.stringify(input)}`, (requestKey) =>
        asks.returnItems({ ...input, requestKey }),
      ),
  );
