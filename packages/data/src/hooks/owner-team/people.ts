// The team's people, logins and devices (T227), for the owner. A PIN is only ever in the answer that made it: it is
// never kept in the cache.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CashierLimitInput,
  DeviceLinkInput,
  EmailLinkInput,
  PersonInput,
  PinInput,
  Team,
  UseHereInput,
} from '@smartapp/core';
import { useAdapters } from '../../adapters/index';
import type { OwnerTeamAdapter } from '../../adapters/types';
import { ownerTeamQk } from './qk';

const ON_NOW_REFRESH_MS = 30_000;

/** Everyone who can log in, the devices and the money limit. Kept fresh while open: "On now" is live. */
export function useTeam(options: { enabled?: boolean } = {}) {
  const { ownerTeam } = useAdapters();
  return useQuery<Team>({
    queryKey: ownerTeamQk.people(),
    queryFn: () => ownerTeam.getTeam(),
    staleTime: 0,
    refetchInterval: ON_NOW_REFRESH_MS,
    refetchOnWindowFocus: true,
    ...(options.enabled === undefined ? {} : { enabled: options.enabled }),
  });
}

/** Each change shows on the People page and in Activity at once. */
function useTeamChange<I, O>(send: (team: OwnerTeamAdapter, input: I) => Promise<O>) {
  const { ownerTeam } = useAdapters();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: I) => send(ownerTeam, input),
    // Also after a failure: someone else may have changed the person first.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ownerTeamQk.all }),
  });
}

export const useAddPerson = () =>
  useTeamChange((team, input: PersonInput) => team.addPerson(input));
export const useChangePerson = () =>
  useTeamChange((team, input: PersonInput & { id: string }) => team.changePerson(input));
export const useNewPin = () => useTeamChange((team, input: { id: string }) => team.newPin(input));
export const useTurnOffPerson = () =>
  useTeamChange((team, input: { id: string }) => team.turnOffPerson(input));
export const useTurnOnPerson = () =>
  useTeamChange((team, input: { id: string }) => team.turnOnPerson(input));
export const useSetMyPin = () => useTeamChange((team, input: PinInput) => team.setMyPin(input));
export const useSetCashierLimit = () =>
  useTeamChange((team, input: CashierLimitInput) => team.setCashierLimit(input));
export const useLinkDevice = () =>
  useTeamChange((team, input: DeviceLinkInput) => team.linkDevice(input));
export function useEmailLink() {
  const { ownerTeam } = useAdapters();
  return useMutation({
    mutationFn: (input: EmailLinkInput & { id: string }) => ownerTeam.emailLink(input),
  });
}
export const useUnlinkDevice = () =>
  useTeamChange((team, input: { id: string }) => team.unlinkDevice(input));

/** Turns this browser into the team's. The owner is logged out here, so nothing is read again after it. */
export function useThisDeviceForTeam() {
  const { ownerTeam } = useAdapters();
  return useMutation({ mutationFn: (input: UseHereInput) => ownerTeam.useThisDevice(input) });
}
