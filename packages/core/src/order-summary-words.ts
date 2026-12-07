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
  discount: (amount: string) => `Discount · −${amount}`,
  reward: (title: string) => `Reward: ${title}`,
  total: (amount: string) => `Total · ${amount}`,
  payment: (method: string, status: string) => `Payment: ${method} · ${status}`,
  code: (code: string) => `Pickup code: ${code}`,
  receipt: (url: string) => `Receipt: ${url}`,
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
