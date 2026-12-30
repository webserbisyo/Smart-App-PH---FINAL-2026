// Words for the full order summary (T154): what Copy order details, Messenger and the owner's Messenger
// button copy, and the receipt's contact card. Their own file (not words.ts), so only the receipt and the
// order panel carry them (words.ts is on every storefront page).
export const orderSummaryWords = {
  heading: (shop: string, orderNo: string) => `${shop} · Order ${orderNo}`,
  placed: (when: string) => `Placed ${when}`,
  how: (type: string, when: string | null) => (when ? `${type} · ${when}` : type),
  name: (name: string) => `Name: ${name}`,
  line: (qty: number, name: string, price: string) => `${qty}× ${name} · ${price}`,
  lineNote: (note: string) => `   Note: ${note}`,
  more: (n: number) => `+ ${n} more ${n === 1 ? 'item' : 'items'}`,
  orderNote: (note: string) => `Note: ${note}`,
  subtotal: (amount: string) => `Subtotal · ${amount}`,
  deliveryFee: (amount: string) => `Delivery fee · ${amount}`,
  discount: (amount: string, label: string | null) => `${label ?? 'Discount'} · −${amount}`,
  reward: (title: string) => `Reward: ${title}`,
  total: (amount: string) => `Total · ${amount}`,
  payment: (method: string, status: string) => `Payment: ${method} · ${status}`,
  // T195: an order paid in two parts says both amounts.
  part: (label: string, amount: string) => `${label} · ${amount}`,
  code: (code: string, type: string) =>
    type === 'delivery' ? `Code: ${code}` : `Pickup code: ${code}`,
  receipt: (url: string) => `Receipt: ${url}`,
} as const;

// The state line at the top of the customer's paper slip and saved picture (T170) when the order is over
// without being made; a live order shows its payment word (Paid, Unpaid, To verify, Pay on delivery).
export const slipStateWords = {
  cancelled: 'Cancelled',
  cancelledRefunded: 'Cancelled · Refunded',
  expired: 'Expired · Not placed',
  givenBack: 'Given back',
  // The receipt's Save image while the picture is still on its way (T170).
  making: 'Making your picture…',
} as const;

// The receipt's contact card and the chat's locked box (T154): Messenger and Call side by side.
export const receiptContactWords = {
  title: 'Questions about your order?',
  text: 'Tap Messenger and your full order is copied, ready to paste.',
  textCall: 'Call the shop and say your order number.',
  button: 'Continue in Messenger',
  call: 'Call',
  callShop: (shop: string, phone: string) => `Call ${shop}, ${phone}`,
  copyNumber: 'Copy number',
  numberCopied: 'Number copied',
  copied: 'Order copied. Paste it in Messenger.',
  detailsCopied: 'Order details copied',
  pasteThis: 'Copy this and paste it in Messenger:',
  copy: 'Copy',
  locked: {
    both: 'Only payment photos for now. Questions about your order? Message or call the shop.',
    messenger: 'Only payment photos for now. Questions about your order? Chat on Messenger.',
    call: 'Only payment photos for now. Questions about your order? Call the shop.',
    none: 'Only payment photos for now.',
  },
} as const;

// The order chat on the receipt (T81), moved here from words.ts (T154) so only the receipt carries it.
export const receiptChatWords = {
  head: (shop: string) => `Chat with ${shop}`,
  headNew: (shop: string) => `Chat with ${shop}, new reply`,
  title: (shop: string) => `Chat with ${shop}`,
  subtitle: (orderNo: string) => `Order ${orderNo} · payment photos`,
  close: 'Close chat',
  placed: (time: string) => `Order placed · ${time}`,
  payAsk: (amount: string, method: string) =>
    `Please send exactly ${amount} by ${method}, then send a photo of your receipt here.`,
  sendPhoto: 'Send payment photo',
  sendNewPhoto: 'Send a new photo',
  openChat: 'Open chat',
  openHint: 'Send the photo in the chat with the shop.',
  used: (sent: number, max: number) => `${sent} of ${max} photos used.`,
  messenger: 'Messenger',
  messengerLabel: 'Continue on Messenger',
  call: 'Call',
  callShop: (shop: string) => `Call ${shop}`,
} as const;
