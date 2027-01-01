import * as React from 'react';

// Opens Change your shop link from a page (T263); the window itself lives in the shell, like Share my shop.
export const ChangeLinkContext = React.createContext<() => void>(() => undefined);

export function useChangeLink(): () => void {
  return React.use(ChangeLinkContext);
}
