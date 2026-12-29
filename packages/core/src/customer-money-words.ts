// What a customer reads when money goes back to them (T230). Its own file, with only the words every shop page
// already carries: the sample shop writes these lines, and the owner's order words must not follow them into the
// customer's download (the 300 KB budget, T31).
import type { PaymentMethod } from './schemas/enums.js';
import { words } from './words.js';

const isCash = (method: PaymentMethod) => method === 'cash' || method === 'cod';

/** What the customer reads on their order, and on their phone. */
export const customerMoneyWords = {
  givenBack: (amount: string, method: PaymentMethod) =>
    isCash(method)
      ? `We gave back ${amount} in cash.`
      : `We sent back ${amount} by ${words.shop.paymentMethod[method]}.`,
  // `ending`: the last numbers of the mobile it goes to; null once the shop deleted it.
  promised: (amount: string, ending: string | null) =>
    ending === null
      ? `We said we will send ${amount} to your number.`
      : `We will send ${amount} to your number ending ${ending}.`,
  refused: (amount: string) => `We did not send ${amount}. Message us if this is not right.`,
  push: {
    givenBack: (no: string, amount: string, method: PaymentMethod) =>
      isCash(method)
        ? `Order ${no}: ${amount} given back in cash. Not right? Message us.`
        : `Order ${no}: ${amount} sent back by ${words.shop.paymentMethod[method]}. Not right? Message us.`,
    promised: (no: string, amount: string) => `Order ${no}: we will send you ${amount}.`,
  },
} as const;
