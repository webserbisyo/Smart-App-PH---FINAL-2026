// The shop's receipt lives in core since T256, so the customer's slip on the storefront reads the same rows.
export {
  receiptDoc,
  receiptQrLink,
  type ReceiptFacts,
  type ReceiptOrder,
} from '@smartapp/core/rules/receipt-paper';
