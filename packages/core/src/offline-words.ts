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
  // Settings › Devices (T180, blueprint 6.8).
  devices: {
    sectionTitle: 'Devices',
    sectionLine: 'Phones that sell without internet',
    title: 'Sell without internet',
    intro:
      'Turn on a phone here and New order keeps working for walk-in cash sales when the internet drops. Each sale waits on the phone and is sent when the internet is back.',
    offTitle: 'Offline sales are off for your shop',
    offBody: 'Smart App PH support turns this on for a shop. Until then, New order needs internet.',
    loadError: "Couldn't load your phones. Check your connection, then try again.",
    tryAgain: 'Try again',
    thisPhone: 'This phone',
    checksTitle: 'Before this phone can sell offline',
    nameLabel: 'Phone name',
    namePlaceholder: 'Counter phone',
    nameHint: 'So you can tell your phones apart.',
    arm: 'Sell offline on this phone',
    arming: 'Turning on…',
    armedDone: 'On',
    turningOff: 'Turning off…',
    armedTitle: (label: string) => `This phone sells offline as ${label}`,
    armedBody: (until: string) =>
      `Connect before ${until} to keep it on. It renews by itself whenever the phone is online.`,
    armedToast: (label: string) => `This phone can now sell offline as ${label}`,
    // The app's own files are saved after the phone is turned on (T237).
    filesSaving: 'Getting ready. Keep the app open and stay online until this says Ready.',
    filesReady: 'Ready. The app opens without internet.',
    armFailed: "Couldn't turn on this phone. Check the lines above, then try again.",
    helpMode: "Help mode can't turn on a phone for offline sales.",
    listTitle: 'Phones',
    listEmpty: 'No phone sells offline yet.',
    mine: 'This phone',
    lastSeen: (when: string) => `Last online ${when}`,
    neverSeen: 'Not online since it was turned on',
    notSent: (n: number) => `${n} not sent`,
    toCheck: (n: number) => `${n} to check`,
    allSent: 'All sent',
    turnedOff: 'Turned off',
    expired: 'Needs internet to sell offline again',
    turnOff: 'Turn off',
    turnOffTitle: (name: string) => `Turn off ${name}?`,
    turnOffBody:
      "This phone stops taking offline sales. Sales it already sent stay in Orders. Sales still on it can't be sent after this.",
    turnOffBlocked: (n: number) =>
      `${n} ${n === 1 ? 'sale' : 'sales'} on this phone ${n === 1 ? 'is' : 'are'} not sent yet. Send them first, or save a copy.`,
    turnOffConfirm: 'Turn off',
    turnOffCancel: 'Keep on',
    turnedOffToast: 'Phone turned off',
    howTitle: 'How selling without internet works',
    how: [
      'Each sale is saved on this phone and gets a short number like A-12. Its real order number comes when the phone is back online.',
      'Members: find them by name or member code. Their stamp is added when the sale is sent.',
      'GCash, Maya and bank payments, pickup and delivery, prizes, new members and changing orders need internet.',
      'Keep the app open when the internet is back so the sales can be sent. The top bar shows how many are not sent.',
      "Don't log out, clear the app's data, delete the app or reset the phone while sales are not sent. You would lose them.",
      'Connect at least once every 3 days. After that the phone stops taking offline sales until it gets your newest menu.',
    ],
  },
  // New order with no internet on a phone that is on (T180).
  sale: {
    banner: (label: string) =>
      `No internet. Selling offline as phone ${label}: walk-in customers paying cash.`,
    needsInternet: 'Pickup, delivery, GCash, Maya, prizes and vouchers need internet.',
    // T190: the short line on New order, with a close button; the top bar keeps an Offline sign.
    bannerShort: (label: string) => `No internet · phone ${label} · walk-in cash only`,
    hideBanner: 'Hide this note',
    chipOffline: 'Offline',
    chipOfflineAria: (label: string) => `Offline, selling as phone ${label}. Tap for details.`,
    packOld:
      "This phone hasn't been online for 3 days, so it can't sell offline. Connect to the internet to get your newest menu.",
    noPack: 'This phone has no copy of your menu yet. Connect to the internet once.',
    offlineOff:
      'No internet. New order needs internet on this phone. To sell without internet, turn it on in Settings › Devices.',
    openDevices: 'Open Devices',
    basket: 'Sale',
    member: 'Member (optional)',
    memberSearch: 'Name or member code',
    memberNone: 'No member with that name or code on this phone.',
    memberHint: 'Their stamp is added when the sale is sent.',
    memberPick: (name: string) => `Add ${name}`,
    memberRemove: 'Remove member',
    walkIn: 'Walk-in',
    cash: 'Cash, paid now',
    save: (total: string) => `Save sale · ${total}`,
    saving: 'Saving…',
    savedDone: 'Saved',
    savedTitle: (label: string) => `Saved · ${label}`,
    savedBody: 'Cash sale saved on this phone. It is sent by itself when the internet is back.',
    sentNow: (no: string) => `Sent · order ${no}`,
    print: 'Print slip',
    next: 'New sale',
    problems: {
      not_walk_in: 'Only walk-in sales can be saved without internet.',
      not_cash: 'Only cash sales can be saved without internet.',
      prize: 'Prizes and vouchers need internet.',
      discount: 'This discount needs internet. Take it off, or connect first.',
      missing_price:
        'An item on this sale has no saved price on this phone. Remove it, or connect to the internet to refresh the menu.',
      over_sale_cap: (max: string) =>
        `A sale without internet can be up to ${max}. Take some items out, or sell it when the internet is back.`,
      over_hour_cap:
        'This phone saved 60 sales in the last hour. Wait a little, or connect to the internet.',
      pack_expired:
        "This phone hasn't been online for 3 days. Connect to the internet to keep selling.",
      plan_paused: 'Your plan is paused, so new sales are off. Pay in Plan first.',
      not_armed: 'This phone is not on for offline sales. Turn it on in Settings › Devices.',
      no_pack: 'This phone has no copy of your menu yet. Connect to the internet once.',
    },
  },
  // The paper slip of an offline sale (decision 18A): no QR until it is sent.
  slip: {
    title: (label: string) => `Sale ${label}`,
    tag: 'Offline',
    paid: 'PAID · CASH',
    later: 'Order number comes once back online.',
    footer: 'Not a receipt',
  },
  // The top-bar chip and the list of sales on this phone (T180).
  unsent: {
    chip: (n: number) => `${n} not sent`,
    chipCheck: (n: number) => `${n} to check`,
    chipAria: (n: number) =>
      `${n} offline ${n === 1 ? 'sale' : 'sales'} on this phone. Open the list`,
    title: 'Sales on this phone',
    body: 'Sales made without internet wait here until they reach your Orders.',
    empty: 'Every offline sale is sent.',
    sendNow: 'Send now',
    sending: 'Sending…',
    sentAll: 'All sent',
    stillOffline: 'Still no internet. The sales stay on this phone and go when it is back.',
    signedOut: 'Log in again to send the sales on this phone.',
    tryAgain: 'Try again',
    saveCopy: 'Save a copy',
    copyHint: 'If sending keeps failing, save a copy and send it to Smart App PH support.',
    sentTitle: 'Sent in the last 7 days',
    states: {
      queued: 'Waiting to send',
      sending: 'Sending',
      sent: (no: string) => `Sent as order ${no}`,
      needs_check: 'Needs a look',
    },
    stored: (n: number) => `${n} saved ${n === 1 ? 'record' : 'records'} could not be read`,
    backOnline: (n: number) => `Back online. Sending ${n} offline ${n === 1 ? 'sale' : 'sales'}…`,
  },
  // Log out with sales still on the phone (decision 11A).
  logout: {
    title: (n: number) => `${n} offline ${n === 1 ? 'sale is' : 'sales are'} not sent`,
    body: 'Logging out now would lose them. Send them first. If sending keeps failing, save a copy.',
    sendNow: 'Send now',
    saveCopy: 'Save a copy',
    stay: 'Stay logged in',
  },
  // The owner's order panel for a sale that came from a phone (T180).
  order: {
    title: (label: string) => `Sold without internet · ${label}`,
    soldAt: (when: string) => `Sold on the phone ${when}`,
    sentAt: (when: string) => `Reached Orders ${when}`,
    flags: {
      price_changed:
        'The price changed after the phone saved the menu. The customer paid the phone price.',
      price_not_recognized: "A price on this sale didn't match your menu copy. Check the total.",
      item_changed: 'An item changed or was removed after the phone saved the menu.',
      sold_past_limit: 'Sold past a sold-out or daily limit.',
      member_removed: 'The member was removed, so no stamp was added.',
      plan_paused: 'Sold while the plan was paused.',
      time_adjusted: "The phone's clock was off, so the sale time was adjusted.",
      over_cap: 'Bigger than the offline sale limit. Check it.',
      late_sync: 'Sent more than a day after the sale.',
      key_reused: 'The phone sent a different sale with the same id. Check the phone.',
    },
  },
  // Home (T180): sales on this phone that need the owner.
  home: {
    title: (n: number) => `${n} offline ${n === 1 ? 'sale needs' : 'sales need'} a look`,
    waiting: (n: number) => `${n} offline ${n === 1 ? 'sale is' : 'sales are'} waiting to send`,
    open: 'Open',
  },
  // Super Admin (T182): every phone that sells offline, and the shop's switch.
  admin: {
    nav: 'Offline phones',
    title: 'Offline phones',
    line: 'Every phone that sells without internet, from its last check-in. Phones that need a look come first.',
    empty: 'No phone sells offline yet',
    emptyLine:
      'Turn on Sell without internet for a test shop, then turn on a phone in its Settings › Devices.',
    loadError: "Couldn't load the phones. Check your connection, then try again.",
    tryAgain: 'Try again',
    columns: {
      shop: 'Shop',
      phone: 'Phone',
      lastSeen: 'Last online',
      notSent: 'Not sent',
      oldest: 'Oldest unsent',
      toCheck: 'To check',
      saved: 'Storage',
      build: 'App build',
    },
    alarm: {
      not_seen: 'Not seen for 3 days',
      old_queue: 'Unsent for over a day',
    },
    mayBeLost: (n: number, since: string) =>
      `${n} not sent since ${since}. These may be lost if the phone doesn't come back.`,
    notSent: (n: number) => `${n} not sent`,
    allSent: 'All sent',
    toCheck: (n: number) => `${n} to check`,
    unreadable: (n: number) => `${n} unreadable`,
    saved: { yes: 'Saved for good', no: 'May be cleared', unknown: 'Not known' },
    neverSeen: 'Not online since it was turned on',
    since: (when: string) => `since ${when}`,
    openShop: 'Open shop',
    switchLabel: 'Sell without internet',
    switchLine:
      'New order keeps working for walk-in cash sales on the phones the owner turns on. Turning it off turns off every phone; sales still on them stay there.',
    switchTestOnly: 'Only a test or sample shop can have this on until the pilot.',
    switchOn: 'Selling without internet is on',
    switchOff: 'Selling without internet is off',
  },
} as const;
