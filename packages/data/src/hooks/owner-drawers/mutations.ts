import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CountDrawerInput, DrawerMoveInput, OpenDrawerInput } from '@smartapp/core';
import { useAdapters } from '../../adapters/index';
import type { OwnerDrawersAdapter } from '../../adapters/types';
import { ownerAsksQk } from '../owner-asks/qk';
import { ownerTeamQk } from '../owner-team/qk';
import { useSameSend, type SameSend } from '../same-send';
import { ownerDrawersQk } from './qk';

/** Something about a drawer changed, or somebody else was faster: the drawers, Activity and my limit are read again. */
function useDrawerChange<I, O>(
  send: (drawers: OwnerDrawersAdapter, input: I, sameSend: SameSend) => Promise<O>,
) {
  const { ownerDrawers } = useAdapters();
  const qc = useQueryClient();
  const sameSend = useSameSend();
  return useMutation({
    mutationFn: (input: I) => send(ownerDrawers, input, sameSend),
    onSettled: () =>
      Promise.all(
        [ownerDrawersQk.all, ownerAsksQk.all, ownerTeamQk.all].map((queryKey) =>
          qc.invalidateQueries({ queryKey }),
        ),
      ),
  });
}

/** The count at the start. */
export const useOpenDrawer = () =>
  useDrawerChange((drawers, input: OpenDrawerInput, sameSend) =>
    sameSend(JSON.stringify(input), (requestKey) => drawers.openDrawer({ ...input, requestKey })),
  );

/** The count at the end, and taking over. */
export const useCountDrawer = () =>
  useDrawerChange((drawers, input: CountDrawerInput & { id: string }, sameSend) =>
    sameSend(JSON.stringify(input), (requestKey) => drawers.countDrawer({ ...input, requestKey })),
  );

/** Cash out of the drawer, or into it, that is no order's. */
export const useMoveCash = () =>
  useDrawerChange((drawers, input: DrawerMoveInput & { id: string }, sameSend) =>
    sameSend(JSON.stringify(input), (requestKey) => drawers.moveCash({ ...input, requestKey })),
  );

/** "I talked to them." */
export const useLookAtDrawer = () =>
  useDrawerChange((drawers, input: { id: string }) => drawers.lookAtDrawer(input));

/** Closed without counting: somebody forgot it. */
export const useSkipDrawer = () =>
  useDrawerChange((drawers, input: { id: string }) => drawers.skipDrawer(input));
