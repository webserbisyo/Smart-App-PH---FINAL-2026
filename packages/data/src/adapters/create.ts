// Builds the adapters an app uses: sample data, or NestJS area by area (decision T116). Kept apart from the
// React provider so the storefront, which reads sample data until phase 4, never bundles the owner's API
// adapters (its JS budget, T31).
import { dataPlan, usesApi, type ApiArea, type DataPlan } from '../api-areas';
import type { AppEnv, DataSource } from '../env';
import type { OwnerAuth } from '../owner-auth';
import type { StaffDoorClient } from '../staff-door';
import { createApiOnboardingAdapter } from './api/onboarding';
import { createApiOwnerAuth } from './api/owner-auth';
import { createApiOwnerBoardAdapter } from './api/owner-board';
import { createApiOwnerCatalogAdapter } from './api/owner-catalog';
import { createApiOwnerEditorAdapter, createApiOwnShopRead } from './api/owner-editor';
import { createApiOwnerHomeAdapter } from './api/owner-home';
import { createApiOwnerMembersAdapter } from './api/owner-members';
import { createApiOwnerNewsAdapter } from './api/owner-news';
import { createApiOwnerOrdersAdapter } from './api/owner-orders';
import { createApiOwnerAiSetupAdapter } from './api/owner-ai-setup';
import { createApiOwnerSamplesAdapter } from './api/owner-samples';
import { createApiOwnerOfflineAdapter } from './api/owner-offline';
import { createApiOwnerSettingsAdapter } from './api/owner-settings';
import { createApiOwnerAsksAdapter } from './api/owner-asks';
import { createApiOwnerDrawersAdapter } from './api/owner-drawers';
import { createApiOwnerVouchersAdapter } from './api/owner-vouchers';
import { createApiOwnerStockAdapter } from './api/owner-stock';
import { createApiOwnerSalesAdapter } from './api/owner-sales';
import { createApiOwnerTeamAdapter } from './api/owner-team';
import { createApiStaffDoor } from './api/staff-door';
import { createApiPlatformAdapter } from './api/platform';
import { createApiUploadsAdapter } from './api/uploads';
import { lazyAdapters, loadMockStore } from './lazy';
import type { DataAdapters } from './types';

export interface AdapterOptions {
  // The NestJS address (VITE_API_URL); needed once any area comes from the API.
  apiUrl?: string | undefined;
  // Areas to take from the API while the rest stay on sample data (decision T116, per-area switch).
  apiAreas?: readonly ApiArea[] | undefined;
  appEnv?: AppEnv | undefined;
}

export function planOf(source: DataSource, options: AdapterOptions = {}): DataPlan {
  return dataPlan(source, options.apiAreas ?? [], options.appEnv ?? 'development');
}

/**
 * The adapters a build uses. Sample data by default; each area listed in `apiAreas` (all of them with
 * DATA_SOURCE=api) calls NestJS instead. Areas not wired to the API yet stay on sample data outside a live
 * build; a live build refuses sample data altogether (dataPlan).
 */
export function createAdapters(source: DataSource, options: AdapterOptions = {}): DataAdapters {
  const plan = planOf(source, options);
  const mock = lazyAdapters(loadMockStore);
  if (plan.apiAreas.size === 0) return mock;
  const baseUrl = apiUrlOf(options);
  const getToken = async () => null;
  return {
    ...mock,
    ...(usesApi(plan, 'onboarding')
      ? { onboarding: createApiOnboardingAdapter({ baseUrl, getToken }) }
      : {}),
    ...(usesApi(plan, 'uploads') ? { uploads: createApiUploadsAdapter(baseUrl) } : {}),
    ...(usesApi(plan, 'ownerSettings')
      ? { ownerSettings: createApiOwnerSettingsAdapter({ baseUrl, getToken }) }
      : {}),
    ...(usesApi(plan, 'ownerCatalog')
      ? {
          ownerCatalog: createApiOwnerCatalogAdapter({ baseUrl, getToken }),
          ownerAiSetup: createApiOwnerAiSetupAdapter(baseUrl),
          ownerSamples: createApiOwnerSamplesAdapter({ baseUrl, getToken }),
        }
      : {}),
    ...(usesApi(plan, 'ownerEditor')
      ? {
          ownerEditor: createApiOwnerEditorAdapter({ baseUrl, getToken }),
          // The dashboard reads its own shop through the owner route, so it works before going live and
          // in help mode (audit F-39); the rest of the storefront area is the customer's and stays as is.
          storefront: {
            ...mock.storefront,
            getStorefront: createApiOwnShopRead({ baseUrl, getToken }),
          },
        }
      : {}),
    ...(usesApi(plan, 'ownerOrders')
      ? {
          ownerOrders: createApiOwnerOrdersAdapter({ baseUrl, getToken }),
          ownerOffline: createApiOwnerOfflineAdapter({ baseUrl, getToken }),
          ownerBoard: createApiOwnerBoardAdapter({ baseUrl, getToken }),
        }
      : {}),
    ...(usesApi(plan, 'ownerMembers')
      ? { ownerMembers: createApiOwnerMembersAdapter({ baseUrl, getToken }) }
      : {}),
    ...(usesApi(plan, 'ownerNews')
      ? { ownerNews: createApiOwnerNewsAdapter({ baseUrl, getToken }) }
      : {}),
    ...(usesApi(plan, 'ownerHome')
      ? {
          ownerHome: createApiOwnerHomeAdapter({ baseUrl, getToken }),
          ownerSales: createApiOwnerSalesAdapter({ baseUrl, getToken }),
        }
      : {}),
    ...(usesApi(plan, 'ownerTeam')
      ? {
          ownerTeam: createApiOwnerTeamAdapter({ baseUrl, getToken }),
          ownerAsks: createApiOwnerAsksAdapter({ baseUrl, getToken }),
          ownerDrawers: createApiOwnerDrawersAdapter({ baseUrl, getToken }),
          ownerVouchers: createApiOwnerVouchersAdapter({ baseUrl, getToken }),
          ownerStock: createApiOwnerStockAdapter({ baseUrl, getToken }),
        }
      : {}),
    ...(usesApi(plan, 'platform')
      ? { platform: createApiPlatformAdapter({ baseUrl, getToken }) }
      : {}),
  };
}

function apiUrlOf(options: AdapterOptions): string {
  if (!options.apiUrl) throw new Error('Set the API address (VITE_API_URL) to use the API.');
  return options.apiUrl.replace(/\/+$/, '');
}

/** The owner's login for this build: NestJS, or the sample-data mock (development and preview only). */
export function createOwnerAuth(source: DataSource, options: AdapterOptions = {}): OwnerAuth {
  const plan = planOf(source, options);
  if (usesApi(plan, 'ownerAuth')) return createApiOwnerAuth(apiUrlOf(options));
  const mock = () => import('../mocks/owner-auth').then((m) => m.mockOwnerAuth);
  return {
    getSession: async () => (await mock()).getSession(),
    getLogin: async () => (await mock()).getLogin(),
    signIn: async (input) => (await mock()).signIn(input),
    signOut: async () => (await mock()).signOut(),
    signUp: async (input) => (await mock()).signUp(input),
    verifySignupCode: async (input) => (await mock()).verifySignupCode(input),
    resendSignupCode: async (input) => (await mock()).resendSignupCode(input),
    sendResetCode: async (input) => (await mock()).sendResetCode(input),
    resetPassword: async (input) => (await mock()).resetPassword(input),
    startSecondStep: async () => (await mock()).startSecondStep(),
    verifySecondStep: async (input) => (await mock()).verifySecondStep(input),
  };
}

/** The team's login on a shared device (T227): NestJS, or the sample-data mock. */
export function createStaffDoor(source: DataSource, options: AdapterOptions = {}): StaffDoorClient {
  const plan = planOf(source, options);
  if (usesApi(plan, 'ownerTeam')) return createApiStaffDoor(apiUrlOf(options));
  const mock = async () => (await loadMockStore()).staffDoor;
  return {
    door: async () => (await mock()).door(),
    login: async (input) => (await mock()).login(input),
    setPin: async (input) => (await mock()).setPin(input),
    lock: async () => (await mock()).lock(),
    openLink: async (input) => (await mock()).openLink(input),
  };
}
