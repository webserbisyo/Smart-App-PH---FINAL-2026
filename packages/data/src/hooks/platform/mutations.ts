import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type {
  AdminShopDetail,
  BillingNoteInput,
  CloseShopInput,
  CreateClientInput,
  DeleteShopInput,
  ExtendDaysInput,
  NotYetInput,
  PlanPayMethod,
  PlatformSetup,
  RecordPlanPaymentInput,
  ReviewPlanPaymentInput,
  SetTestShopInput,
  TestPlanInput,
  SetTrackingInput,
  StartSupportInput,
  TrackingSummary,
  UndoApprovalInput,
  VoidPlanPaymentInput,
  SetOfflineSalesInput,
  SetShopLinkInput,
  SetShopPlanInput,
} from '@smartapp/core';
import { useAdapters } from '../../adapters/index';
import { putSignedFile, type SentUpload } from '../owner-catalog/mutations';
import type { RequestKeyed } from '../../adapters/types';
import { ownerSettingsQk } from '../owner-settings/qk';
import { onboardingQk } from '../onboarding/index';
import { platformQk } from './qk';

/** A changed shop goes straight into its panel; the lists, Today and Payments refresh behind it. */
function shopChanged(qc: QueryClient, shop: AdminShopDetail): void {
  qc.setQueryData(platformQk.shop(shop.id), shop);
  void qc.invalidateQueries({ queryKey: ['platform', 'shops'] });
  void qc.invalidateQueries({ queryKey: platformQk.today() });
  void qc.invalidateQueries({ queryKey: platformQk.inbox() });
  void qc.invalidateQueries({ queryKey: ['platform', 'payments'] });
  void qc.invalidateQueries({ queryKey: platformQk.tracking() });
  void qc.invalidateQueries({ queryKey: platformQk.offlineDevices() });
  // The demo shares one browser: the owner's own Plan and go-live card show the change too.
  void qc.invalidateQueries({ queryKey: ownerSettingsQk.plan() });
  void qc.invalidateQueries({ queryKey: onboardingQk.status() });
}

function useShopMutation<I>(fn: (input: I) => Promise<AdminShopDetail>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: (shop) => shopChanged(qc, shop) });
}

export function useApproveGoLive() {
  const { platform } = useAdapters();
  return useShopMutation((input: { shopId: string } & RequestKeyed) =>
    platform.approveGoLive(input),
  );
}

export function useNotYetGoLive() {
  const { platform } = useAdapters();
  return useShopMutation((input: NotYetInput & RequestKeyed) => platform.notYetGoLive(input));
}

export function useReviewPlanPayment() {
  const { platform } = useAdapters();
  return useShopMutation((input: ReviewPlanPaymentInput & RequestKeyed) =>
    platform.reviewPlanPayment(input),
  );
}

export function useVoidPlanPayment() {
  const { platform } = useAdapters();
  return useShopMutation((input: VoidPlanPaymentInput & RequestKeyed) =>
    platform.voidPlanPayment(input),
  );
}

export function useUndoPlanApproval() {
  const { platform } = useAdapters();
  return useShopMutation((input: UndoApprovalInput) => platform.undoPlanApproval(input));
}

export function useSetTestShop() {
  const { platform } = useAdapters();
  return useShopMutation((input: SetTestShopInput) => platform.setTestShop(input));
}

/** The shop's Sell without internet switch (decision 14A, T182): test and sample shops only. */
export function useSetOfflineSales() {
  const { platform } = useAdapters();
  return useShopMutation((input: SetOfflineSalesInput) => platform.setOfflineSales(input));
}

/** Changes a shop's link with no wait (T263); the old one keeps opening the shop. */
export function useSetShopLink() {
  const { platform } = useAdapters();
  return useShopMutation((input: SetShopLinkInput) => platform.setShopLink(input));
}

/** Moves a shop to Pro or back to Starter now, with no payment (T225). */
export function useSetShopPlan() {
  const { platform } = useAdapters();
  return useShopMutation((input: SetShopPlanInput) => platform.setShopPlan(input));
}

export function useTestPlan() {
  const { platform } = useAdapters();
  return useShopMutation((input: TestPlanInput) => platform.testPlan(input));
}

export function useRecordPlanPayment() {
  const { platform } = useAdapters();
  return useShopMutation((input: RecordPlanPaymentInput & RequestKeyed) =>
    platform.recordPlanPayment(input),
  );
}

export function useExtendPlan() {
  const { platform } = useAdapters();
  return useShopMutation((input: ExtendDaysInput & RequestKeyed) => platform.extendPlan(input));
}

export function useSendPlanReminder() {
  const { platform } = useAdapters();
  return useShopMutation((input: { shopId: string }) => platform.sendPlanReminder(input));
}

export function useSendOwnerCode() {
  const { platform } = useAdapters();
  return useShopMutation((input: { shopId: string }) => platform.sendOwnerCode(input));
}

export function useSendBillingNote() {
  const { platform } = useAdapters();
  return useShopMutation((input: BillingNoteInput) => platform.sendBillingNote(input));
}

/** The chat is open on screen (T253): the owner's lines count as read, and the counts go down. */
export function useMarkBillingSeen() {
  const { platform } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { shopId: string }) => platform.markBillingSeen(input),
    onSuccess: (_ok, { shopId }) => {
      void qc.invalidateQueries({ queryKey: platformQk.shop(shopId) });
      void qc.invalidateQueries({ queryKey: platformQk.inbox() });
      void qc.invalidateQueries({ queryKey: platformQk.today() });
    },
  });
}

export function useCloseShop() {
  const { platform } = useAdapters();
  return useShopMutation((input: CloseShopInput & RequestKeyed) => platform.closeShop(input));
}

export function useReopenShop() {
  const { platform } = useAdapters();
  return useShopMutation((input: { shopId: string } & RequestKeyed) => platform.reopenShop(input));
}

export function useCreateClientShop() {
  const { platform } = useAdapters();
  return useShopMutation((input: CreateClientInput) => platform.createClientShop(input));
}

export function useDeleteShop() {
  const { platform } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: DeleteShopInput) => platform.deleteShop(input),
    onSuccess: (_ok, input) => {
      qc.removeQueries({ queryKey: platformQk.shop(input.shopId) });
      void qc.invalidateQueries({ queryKey: platformQk.all });
    },
  });
}

export function useMarkLeadContacted() {
  const { platform } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { leadId: string }) => platform.markLeadContacted(input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: platformQk.leads() }),
  });
}

export function useStartSupport() {
  const { platform } = useAdapters();
  return useMutation({ mutationFn: (input: StartSupportInput) => platform.startSupport(input) });
}

export function useEndSupport() {
  const { platform } = useAdapters();
  return useMutation({ mutationFn: () => platform.endSupport() });
}

function useTrackingMutation<I>(fn: (input: I) => Promise<TrackingSummary>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (summary) => {
      qc.setQueryData(platformQk.tracking(), summary);
      void qc.invalidateQueries({ queryKey: platformQk.today() });
    },
  });
}

export function useSetTracking() {
  const { platform } = useAdapters();
  return useTrackingMutation((input: SetTrackingInput) => platform.setTracking(input));
}

export function useRetryTrackEvents() {
  const { platform } = useAdapters();
  return useTrackingMutation<void>(() => platform.retryTrackEvents());
}

export function useSendTestEvent() {
  const { platform } = useAdapters();
  return useTrackingMutation<void>(() => platform.sendTestEvent());
}

/** The founder's GCash or Maya QR for Setup (T156): a signed place, the file, then the confirm. */
export function useUploadSetupQr(method: PlanPayMethod) {
  const { platform } = useAdapters();
  return useMutation({
    mutationFn: async (input: { blob: Blob }): Promise<SentUpload> => {
      const target = await platform.createSetupQrUpload({ method, bytes: input.blob.size });
      const sample = await putSignedFile(target.uploadUrl, input.blob);
      const done = await platform.confirmSetupQr({ path: target.path });
      return { ref: done.ref, bytes: done.bytes, sample };
    },
  });
}

export function useSavePlatformSetup() {
  const { platform } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PlatformSetup) => platform.savePlatformSetup(input),
    onSuccess: (setup) => {
      qc.setQueryData(platformQk.setup(), setup);
      void qc.invalidateQueries({ queryKey: ownerSettingsQk.plan() });
    },
  });
}
