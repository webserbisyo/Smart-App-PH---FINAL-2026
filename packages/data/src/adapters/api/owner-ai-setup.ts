// Set up with AI on NestJS (T254): the files go to our own API, which holds the Gemini key and answers with a
// draft. The shop is the one being helped; anyone not in help mode is refused there.
import { AiReadingSchema } from '@smartapp/core';
import { fetchApi } from '../../api-client';
import type { OwnerAiSetupAdapter } from '../types';

export function createApiOwnerAiSetupAdapter(baseUrl: string): OwnerAiSetupAdapter {
  return {
    readSetup: (input) =>
      fetchApi(`${baseUrl}/owner/ai-setup/read`, AiReadingSchema, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }),
  };
}
