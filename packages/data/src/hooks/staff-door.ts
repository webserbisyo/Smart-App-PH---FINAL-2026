// The team's lock screen (T227). It takes the app's StaffDoorClient (createStaffDoor), like the login hooks do.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { OpenLinkInput, PinInput, StaffDoor, StaffLoginInput } from '@smartapp/core';
import type { StaffDoorClient } from '../staff-door';

// Under a lock nobody else would notice a new order, a person who was turned off or a device that was logged out.
const DOOR_REFRESH_MS = 15_000;

export const staffDoorKey = ['staff-door'] as const;

/** Who may tap their face here. Read again every 15 seconds while the lock screen is open. */
export function useStaffDoor(door: StaffDoorClient) {
  return useQuery<StaffDoor>({
    queryKey: staffDoorKey,
    queryFn: () => door.door(),
    staleTime: 0,
    refetchInterval: DOOR_REFRESH_MS,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
  });
}

function useDoorStep<I>(send: (input: I) => Promise<StaffDoor>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: send,
    // An answer that was already on its way must not put the faces back.
    onMutate: () => queryClient.cancelQueries({ queryKey: staffDoorKey }),
    onSuccess: (next) => queryClient.setQueryData<StaffDoor>(staffDoorKey, next),
    onError: () => queryClient.invalidateQueries({ queryKey: staffDoorKey }),
  });
}

export const useStaffLogin = (door: StaffDoorClient) =>
  useDoorStep((input: StaffLoginInput) => door.login(input));
export const usePickOwnPin = (door: StaffDoorClient) =>
  useDoorStep((input: PinInput) => door.setPin(input));
export const useOpenDeviceLink = (door: StaffDoorClient) =>
  useDoorStep((input: OpenLinkInput) => door.openLink(input));
