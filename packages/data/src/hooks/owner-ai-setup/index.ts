import { useMutation } from '@tanstack/react-query';
import type { ReadSetupInput } from '@smartapp/core';
import { useAdapters } from '../../adapters/index';

/** Reads files and text into a draft (T254). It saves nothing, so there is nothing to refresh. */
export function useReadSetup() {
  const { ownerAiSetup } = useAdapters();
  return useMutation({ mutationFn: (input: ReadSetupInput) => ownerAiSetup.readSetup(input) });
}
