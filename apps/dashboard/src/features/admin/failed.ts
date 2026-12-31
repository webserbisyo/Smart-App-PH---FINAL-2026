import { errorWords } from '@smartapp/core';
import { errorCodeOf } from '@smartapp/data';
import { notify } from '@smartapp/ui/compositions/notify';

/** What went wrong, in our words, for every Super Admin button. */
export const failed = (err: unknown) =>
  notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
