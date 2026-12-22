import * as React from 'react';

// Opens Share my shop from a page (Your shop, T192); the sheet itself lives in the shell.
export const ShareShopContext = React.createContext<() => void>(() => undefined);

export function useShareShop(): () => void {
  return React.use(ShareShopContext);
}
