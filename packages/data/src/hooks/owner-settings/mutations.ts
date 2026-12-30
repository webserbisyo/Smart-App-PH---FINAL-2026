import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type {
  CleanupKind,
  CreateExportInput,
  DeliverySettings,
  FirstPasswordInput,
  HoursSettings,
  NotificationPrefs,
  OrderingSettings,
  OwnerSettings,
  PaymentSettings,
  SaveProfileInput,
  SaveReceiptInput,
  SendBillingNoteInput,
  SendBillingPhotoInput,
  ShopFacts,
  StoredFileIdsInput,
  SetPlanNextInput,
  SubmitPlanPaymentInput,
} from '@smartapp/core';
import { useAdapters } from '../../adapters/index';
import { onboardingQk } from '../onboarding/index';
import { ownerOrdersQk } from '../owner-orders/qk';
import { qk as storefrontQk } from '../storefront/qk';
import { ownerSettingsQk } from './qk';

/**
 * A saved section goes straight into the Settings cache; the storefront, the Orders page's Order times and
 * anything else reading the shop refresh behind it, so the change shows everywhere at once.
 */
function settingsChanged(qc: QueryClient, settings: OwnerSettings): void {
  qc.setQueryData(ownerSettingsQk.settings(), settings);
  void qc.invalidateQueries({ queryKey: storefrontQk.storefront(settings.slug) });
  void qc.invalidateQueries({ queryKey: ownerOrdersQk.bookingRules(settings.slug) });
  // The receipt prints the shop's address and links (T234).
  void qc.invalidateQueries({ queryKey: ownerSettingsQk.receipt() });
  // The setup checklist on Home ticks itself (T249).
  void qc.invalidateQueries({ queryKey: onboardingQk.all });
}

export function useSaveShopFacts() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ShopFacts) => ownerSettings.saveShopFacts(input),
    onSuccess: (s) => settingsChanged(qc, s),
  });
}

export function useSaveHours() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: HoursSettings) => ownerSettings.saveHours(input),
    onSuccess: (s) => settingsChanged(qc, s),
  });
}

export function useSaveOrdering() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: OrderingSettings) => ownerSettings.saveOrdering(input),
    onSuccess: (s) => settingsChanged(qc, s),
  });
}

/** The receipt's look (T234); every device that prints reads it again within minutes. */
export function useSaveReceipt() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveReceiptInput) => ownerSettings.saveReceipt(input),
    onSuccess: (receipt) => qc.setQueryData(ownerSettingsQk.receipt(), receipt),
  });
}

export function useSaveDelivery() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: DeliverySettings) => ownerSettings.saveDelivery(input),
    onSuccess: (s) => settingsChanged(qc, s),
  });
}

export function useSavePayments() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PaymentSettings) => ownerSettings.savePayments(input),
    onSuccess: (s) => settingsChanged(qc, s),
  });
}

export function useSaveProfile() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveProfileInput) => ownerSettings.saveProfile(input),
    onSuccess: (profile) => {
      qc.setQueryData(ownerSettingsQk.profile(), profile);
      void qc.invalidateQueries({ queryKey: ownerSettingsQk.storage() });
      void qc.invalidateQueries({ queryKey: onboardingQk.all });
    },
  });
}

export function useSendPasswordCode() {
  const { ownerSettings } = useAdapters();
  return useMutation({ mutationFn: () => ownerSettings.sendPasswordCode() });
}

export function useResetPasswordWithCode() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { code: string; newPassword: string }) =>
      ownerSettings.resetPasswordWithCode(input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: onboardingQk.all }),
  });
}

/** The first password, with no code (T249); the setup checklist ticks itself. */
export function useSetFirstPassword() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: FirstPasswordInput) => ownerSettings.setFirstPassword(input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: onboardingQk.all }),
  });
}

export function useSignOutEverywhere() {
  const { ownerSettings } = useAdapters();
  return useMutation({ mutationFn: () => ownerSettings.signOutEverywhere() });
}

export function useRequestAccountDelete() {
  const { ownerSettings } = useAdapters();
  return useMutation({ mutationFn: () => ownerSettings.requestAccountDelete() });
}

export function useSaveNotificationPrefs() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NotificationPrefs) => ownerSettings.saveNotificationPrefs(input),
    onSuccess: (prefs) => qc.setQueryData(ownerSettingsQk.notifications(), prefs),
  });
}

/** Alerts on or off for this device; the answer is kept under the device's push address. */
export function useSetDeviceAlerts() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (
      input:
        { on: true; endpoint: string; subscription: unknown } | { on: false; endpoint: string },
    ) =>
      input.on
        ? ownerSettings.turnOnDeviceAlerts({ subscription: input.subscription })
        : ownerSettings.turnOffDeviceAlerts({ endpoint: input.endpoint }),
    onSuccess: (answer, input) =>
      qc.setQueryData(ownerSettingsQk.deviceAlerts(input.endpoint), answer),
  });
}

/** Send a test alert to this device (T153). */
export function useTestDeviceAlert() {
  const { ownerSettings } = useAdapters();
  return useMutation({
    mutationFn: (endpoint: string) => ownerSettings.testDeviceAlert({ endpoint }),
  });
}

export function useSubmitPlanPayment() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SubmitPlanPaymentInput) => ownerSettings.submitPlanPayment(input),
    onSuccess: (plan) => qc.setQueryData(ownerSettingsQk.plan(), plan),
  });
}

/** Back to Starter after the paid days, or keep Pro (T225). */
export function useSetPlanNext() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SetPlanNextInput) => ownerSettings.setPlanNext(input),
    onSuccess: (plan) => qc.setQueryData(ownerSettingsQk.plan(), plan),
  });
}

/** A note in the Billing chat (T88). */
export function useSendPlanNote() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SendBillingNoteInput) => ownerSettings.sendPlanNote(input),
    onSuccess: (plan) => qc.setQueryData(ownerSettingsQk.plan(), plan),
  });
}

export function useSendPlanPhoto() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SendBillingPhotoInput) => ownerSettings.sendPlanPhoto(input),
    onSuccess: (plan) => qc.setQueryData(ownerSettingsQk.plan(), plan),
  });
}

export function useMarkPlanChatSeen() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => ownerSettings.markPlanChatSeen(),
    onSuccess: (plan) => qc.setQueryData(ownerSettingsQk.plan(), plan),
  });
}

export function useRunCleanup() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { kind: CleanupKind; token: string }) => ownerSettings.runCleanup(input),
    onSuccess: (summary) => {
      qc.setQueryData(ownerSettingsQk.storage(), summary);
      void qc.invalidateQueries({ queryKey: ['owner-settings', 'cleanup'] });
      void qc.invalidateQueries({ queryKey: ownerSettingsQk.files() });
    },
  });
}

export function useCreateExport() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateExportInput) => ownerSettings.createExport(input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ownerSettingsQk.storage() }),
  });
}

/** Deletes the ticked files (T93); the meter and the library read again. */
export function useDeleteStoredFiles() {
  const { ownerSettings } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: StoredFileIdsInput) => ownerSettings.deleteStoredFiles(input),
    onSuccess: (summary) => {
      qc.setQueryData(ownerSettingsQk.storage(), summary);
      void qc.invalidateQueries({ queryKey: ownerSettingsQk.files() });
      void qc.invalidateQueries({ queryKey: ['owner-settings', 'cleanup'] });
    },
  });
}

/** A zip of the ticked files (T93). */
export function useDownloadStoredFiles() {
  const { ownerSettings } = useAdapters();
  return useMutation({
    mutationFn: (input: StoredFileIdsInput) => ownerSettings.downloadStoredFiles(input),
  });
}
