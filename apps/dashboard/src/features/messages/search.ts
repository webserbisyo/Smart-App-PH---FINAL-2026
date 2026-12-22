import { z } from 'zod';

// /messages?show=all (T192): the page opens on To check; All is every chat, newest first.
export const MessagesSearchSchema = z.object({
  show: z.enum(['all']).optional().catch(undefined),
});
