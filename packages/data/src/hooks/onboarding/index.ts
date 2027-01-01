// Sign-up and going live (T89, T90).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  PLAN_TRIAL_DAYS,
  type RegisterShopInput,
  type SignupLeadInput,
  type TrackInput,
} from '@smartapp/core';
import { useAdapters } from '../../adapters/index';

export const onboardingQk = {
  all: ['onboarding'] as const,
  status: () => ['onboarding', 'status'] as const,
};

/** T261: the free trial days from Super Admin › Setup. Until it answers, screens show PLAN_TRIAL_DAYS. */
export function usePlanOffer() {
  const { onboarding } = useAdapters();
  return useQuery({
    queryKey: [...onboardingQk.all, 'offer'] as const,
    queryFn: () => onboarding.getPlanOffer(),
    staleTime: 10 * 60_000,
  });
}

/** The free trial days to show: Setup's, or PLAN_TRIAL_DAYS until it answers (T261). */
export function useTrialDays(): number {
  return usePlanOffer().data?.trialDays ?? PLAN_TRIAL_DAYS;
}

/** The owner's shop stage and go-live checklist; while asked, it looks again every 30 s. */
export function useOnboarding(enabled = true) {
  const { onboarding } = useAdapters();
  return useQuery({
    queryKey: onboardingQk.status(),
    queryFn: () => onboarding.getOnboarding(),
    refetchInterval: (query) => (query.state.data?.stage === 'asked' ? 30_000 : false),
    enabled,
  });
}

export function useAskToGoLive() {
  const { onboarding } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => onboarding.askToGoLive(),
    onSuccess: (status) => qc.setQueryData(onboardingQk.status(), status),
  });
}

/** Step 2 of sign-up: saved as a lead the moment the person asks for the code. */
export function useSaveSignupLead() {
  const { onboarding } = useAdapters();
  return useMutation({ mutationFn: (input: SignupLeadInput) => onboarding.saveSignupLead(input) });
}

/** After the email code: makes the shop for the new login. */
export function useRegisterShop() {
  const { onboarding } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RegisterShopInput) => onboarding.registerShop(input),
    onSuccess: (status) => qc.setQueryData(onboardingQk.status(), status),
  });
}

/** A browser event the server sends on to Meta with the same id (T90). Never blocks the page. */
export function useTrackEvent() {
  const { onboarding } = useAdapters();
  return useMutation({ mutationFn: (input: TrackInput) => onboarding.trackEvent(input) });
}
