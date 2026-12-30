import { z } from 'zod';
import { PARTS } from './draft.js';

// /setup-ai?part=hours (T254): the open part of the draft. `pay` only says why payments are not here.
export const TABS = [...PARTS, 'pay'] as const;
export type SetupTab = (typeof TABS)[number];
export const SetupAiSearchSchema = z.object({
  part: z.enum(TABS).optional().catch(undefined),
});
