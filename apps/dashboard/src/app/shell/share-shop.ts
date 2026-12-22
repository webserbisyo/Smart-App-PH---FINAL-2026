import * as React from 'react';

/** The links Share my shop can open on: the shop, Get the app, or the stamp card's Join page (T194). */
export type ShareTab = 'shop' | 'app' | 'join';

// Opens Share my shop from a page (Your shop, T192); the sheet itself lives in the shell.
export const ShareShopContext = React.createContext<(tab?: ShareTab) => void>(() => undefined);

export function useShareShop(): (tab?: ShareTab) => void {
  return React.use(ShareShopContext);
}
