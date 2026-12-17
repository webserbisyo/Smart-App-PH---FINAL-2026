// Words for selling without internet (offline New order, T176 onward). Plain English, short (smartapp-ui-writing).
export const offlineWords = {
  // Phone storage failures (OfflineStorageError codes); kept here, not in the shared error words, so the
  // storefront never carries them.
  storage: {
    phone_storage_full:
      'This phone is full, so the sale was not saved. Free some space, then try again.',
    phone_storage_lost:
      "This phone couldn't save the sale. Close the app, open it again, then try again.",
  },
  // An add-on deleted from the menu before an offline sale that used it was sent (T178).
  removedOption: 'Removed add-on',
  arming: {
    installed: {
      ok: 'Installed as an app',
      warn: 'Not installed as an app. It works, but installing keeps sales safer.',
      fail: 'Install the app first. On iPhone, offline sales only work in the installed app.',
    },
    storage: {
      ok: 'This phone can save sales',
      fail: "This phone can't save sales. Close private browsing or try another browser.",
    },
    persisted: {
      ok: 'Saved for good: the phone won’t clear your sales',
      warn: 'Not saved for good yet. Keep the app installed and open it every few days.',
    },
    space: {
      ok: 'Enough free space',
      fail: 'Less than 50 MB free. Free some space, then try again.',
      unknown: 'Free space unknown',
    },
    pack: {
      ok: 'Menu copy saved on this phone',
      fail: 'Connect to the internet to save a copy of your menu.',
    },
    plan: {
      ok: 'Plan active',
      fail: 'Your plan is paused. Pay in Plan first.',
    },
    flag: {
      ok: 'Offline sales are on for your shop',
      fail: 'Offline sales are not on for your shop yet. Ask Smart App PH support.',
    },
  },
} as const;
