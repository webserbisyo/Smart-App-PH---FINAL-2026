import { membersWords, pointsMembersWords, type MembersWords } from '@smartapp/core';
import { useStampCard } from '@smartapp/data';

/** What Members says in this shop (T240): stamps, or points once the shop gives those. */
export function useMembersWords(): MembersWords {
  return useStampCard().data?.points ? pointsMembersWords : membersWords;
}
