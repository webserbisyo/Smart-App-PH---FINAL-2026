import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type {
  AddMemberInput,
  AddMemberListInput,
  CheckMemberListInput,
  AdjustStampsInput,
  ClaimCancelReason,
  EditMemberInput,
  MemberDetail,
  PinSettings,
  StampCardSettings,
  StampCardStatus,
  PointsDraft,
} from '@smartapp/core';
import { useAdapters } from '../../adapters/index';
import { ownerHomeQk } from '../owner-home/qk';
import { ownerMembersQk } from './qk';

/** The changed member goes straight into its cache; the list numbers refresh behind it. */
function memberChanged(qc: QueryClient, member: MemberDetail): void {
  qc.setQueryData(ownerMembersQk.member(member.id), member);
  void qc.invalidateQueries({ queryKey: ownerMembersQk.overview() });
  void qc.invalidateQueries({ queryKey: ownerMembersQk.lists() });
  void qc.invalidateQueries({ queryKey: ownerHomeQk.all });
}

function cardChanged(qc: QueryClient, card: StampCardSettings): void {
  qc.setQueryData(ownerMembersQk.stampCard(), card);
  void qc.invalidateQueries({ queryKey: ownerMembersQk.all });
  void qc.invalidateQueries({ queryKey: ownerHomeQk.all });
  // New order and the previews read the card from the shop.
  void qc.invalidateQueries({ queryKey: ['storefront'] });
}

export function useGiveStamp() {
  const { ownerMembers } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { customerId: string; clientKey: string; confirmRecent: boolean }) =>
      ownerMembers.giveStamp(input),
    onSuccess: (change) => memberChanged(qc, change.member),
  });
}

export function useUndoChange() {
  const { ownerMembers } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { customerId: string; entryId: string }) => ownerMembers.undoChange(input),
    onSuccess: (member) => {
      memberChanged(qc, member);
      void qc.invalidateQueries({ queryKey: ownerMembersQk.claims() });
      void qc.invalidateQueries({ queryKey: ownerMembersQk.stampCard() });
    },
  });
}

export function useAdjustStamps() {
  const { ownerMembers } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AdjustStampsInput) => ownerMembers.adjustStamps(input),
    onSuccess: (member) => memberChanged(qc, member),
  });
}

export function useRewardAtCounter() {
  const { ownerMembers } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { customerId: string; clientKey: string; prizeId?: string | null }) =>
      ownerMembers.useReward(input),
    onSuccess: (change) => {
      memberChanged(qc, change.member);
      void qc.invalidateQueries({ queryKey: ownerMembersQk.claims() });
      void qc.invalidateQueries({ queryKey: ownerMembersQk.stampCard() });
    },
  });
}

export function useSaveMemberNote() {
  const { ownerMembers } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { customerId: string; note: string | null }) =>
      ownerMembers.saveMemberNote(input),
    onSuccess: (member) => qc.setQueryData(ownerMembersQk.member(member.id), member),
  });
}

export function useRemoveMember() {
  const { ownerMembers } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { customerId: string }) => ownerMembers.removeMember(input),
    onSuccess: (_ok, input) => {
      qc.removeQueries({ queryKey: ownerMembersQk.member(input.customerId) });
      void qc.invalidateQueries({ queryKey: ownerMembersQk.overview() });
      void qc.invalidateQueries({ queryKey: ownerMembersQk.lists() });
    },
  });
}

export function useAddMember() {
  const { ownerMembers } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AddMemberInput) => ownerMembers.addMember(input),
    onSuccess: ({ member }) => memberChanged(qc, member),
  });
}

/** Who on a pasted list already has a card (T218). */
export function useCheckMemberList() {
  const { ownerMembers } = useAdapters();
  return useMutation({
    mutationFn: (input: CheckMemberListInput) => ownerMembers.checkMemberList(input),
  });
}

/** One batch of a list. The Members numbers and lists refresh after each one, so stopping halfway shows right. */
export function useAddMemberList() {
  const { ownerMembers } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AddMemberListInput) => ownerMembers.addMemberList(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ownerMembersQk.overview() });
      void qc.invalidateQueries({ queryKey: ownerMembersQk.lists() });
    },
  });
}

export function useEditMember() {
  const { ownerMembers } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: EditMemberInput & { customerId: string }) => ownerMembers.editMember(input),
    onSuccess: (member) => memberChanged(qc, member),
  });
}

export function useNewStarterPin() {
  const { ownerMembers } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { customerId: string }) => ownerMembers.newStarterPin(input),
    onSuccess: ({ member }) => qc.setQueryData(ownerMembersQk.member(member.id), member),
  });
}

export function useSavePinSettings() {
  const { ownerMembers } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PinSettings) => ownerMembers.savePinSettings(input),
    onSuccess: (next) => qc.setQueryData(ownerMembersQk.pinSettings(), next),
  });
}

export function useFindMember() {
  const { ownerMembers } = useAdapters();
  return useMutation({ mutationFn: (input: { code: string }) => ownerMembers.findMember(input) });
}

function useClaimChange<I>(run: (input: I) => Promise<{ customerId: string }>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (claim) => {
      void qc.invalidateQueries({ queryKey: ownerMembersQk.claims() });
      void qc.invalidateQueries({ queryKey: ownerMembersQk.member(claim.customerId) });
      void qc.invalidateQueries({ queryKey: ownerMembersQk.overview() });
      void qc.invalidateQueries({ queryKey: ownerMembersQk.lists() });
      void qc.invalidateQueries({ queryKey: ownerMembersQk.stampCard() });
      void qc.invalidateQueries({ queryKey: ownerHomeQk.all });
    },
  });
}

export function useGiveClaim() {
  const { ownerMembers } = useAdapters();
  return useClaimChange((input: { claimId: string }) => ownerMembers.giveClaim(input));
}

export function useCancelClaim() {
  const { ownerMembers } = useAdapters();
  return useClaimChange((input: { claimId: string; reason: ClaimCancelReason }) =>
    ownerMembers.cancelClaim(input),
  );
}

export function useSaveStampCard() {
  const { ownerMembers } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: StampCardSettings) => ownerMembers.saveStampCard(input),
    onSuccess: (card) => cardChanged(qc, card),
  });
}

export function useSavePoints() {
  const { ownerMembers } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PointsDraft) => ownerMembers.savePoints(input),
    onSuccess: (card) => cardChanged(qc, card),
  });
}

export function useBackToStamps() {
  const { ownerMembers } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => ownerMembers.backToStamps(),
    onSuccess: (card) => cardChanged(qc, card),
  });
}

export function useSetStampCardStatus() {
  const { ownerMembers } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { status: StampCardStatus }) => ownerMembers.setStampCardStatus(input),
    onSuccess: (card) => cardChanged(qc, card),
  });
}
