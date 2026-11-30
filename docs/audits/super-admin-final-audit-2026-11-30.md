# Super Admin final audit (2026-11-30) and its fixes (T133)

The report is the Claude Doc https://claude.ai/artifact/Ls2ZjCR3NbJ6WXoJN67Jui (4 must fix, 16 should fix, 10 for later). The founder said yes to every recommendation (Q1 fix all must and should items, Q2 one migration on dev, Q3 delete option A, Q4 our own idempotency table, Q5 push the tests with the fixes).

How it was tested: a local Supabase with every migration, the API integration suite (126 tests) and `apps/api/test/integration/final-audit.test.ts` (24 tests: the 19 that failed in the report, plus Void, Not yet, Cancel closing, a deleted shop keeping its money and slug, and a help tab without the shop header). All pass after the fixes.

Migration: `supabase/migrations/20261203100000_super_admin_final_audit.sql`.

## Must fix

| #   | Finding                                                                                   | Outcome                                                                                                                                                                                                                                                                         |
| --- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | Trials that ran out unpaid never showed on Today                                          | Fixed: one rule in core (`adminNeeds`) for the API and sample data; overdue and paused use the end date (paid-until, or the trial's last day). Tests F1, F2.                                                                                                                    |
| M2  | Delete forever failed for any shop with payment Meta events, and erased money and history | Fixed (Q3 option A): approved and voided payments stay with the shop's name (`plan_payments.shop_name`, tenant set null) for Payments and the monthly totals; the shop's other payments, leads, Storage files and owner logins go; a real shop's link stays reserved. Test F11. |
| M3  | Help mode's cookie was shared by every tab, so writes could land in the wrong shop        | Fixed: the dashboard sends `X-Help-Shop` from the tab's own storage; without it the API ignores help mode, and a different shop answers 409 `support_moved`. One open session per founder (unique index). Test F3.                                                              |
| M4  | Undo restored dates from the audit log and plan writes raced                              | Fixed: each approval keeps its before and after dates; Undo and Void take off only that payment's days (`planWithoutPayment`); every plan write locks the shop row first, then the payment. Tests F5, F6, F7, F7b.                                                              |

## Should fix

| #   | Finding                                                          | Outcome                                                                                                                                           |
| --- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | A shop customer could not sign up as an owner with their email   | Fixed: an account with no shop gets the code, and the password from step 2 is set on verify. Test F16.                                            |
| S2  | An owner filling sign-up step 1 again became a new lead and Lead | Fixed: step 1 answers `email_taken` (Log in) for an email that already has a shop (`private.account_has_shop`). Test F15.                         |
| S3  | Test mode with no test code sent test events as live             | Fixed: without `META_TEST_EVENT_CODE` test rows are skipped (`no_test_code`) and Tracking shows a warning. Test F18.                              |
| S4  | Paying after a planned close still closed the shop; no Cancel    | Fixed: a payment or extra days moves or cancels the planned close; the panel has Cancel closing. Test F12.                                        |
| S5  | Cash and bank references had to be unique across all shops       | Fixed: unique only for GCash and Maya; approved and recorded payments get a receipt number (SA-2026-0001), shown to the owner and in the CSV. F9. |
| S6  | A retried write ran twice                                        | Fixed (Q4): `Idempotency-Key` header kept in `request_keys` inside the request's transaction; the same key answers the kept answer. Test F10.     |
| S7  | Two quick taps on Approve and go live both passed                | Fixed: the shop row is locked and the stage must still be Asked or Setting up. Test F8.                                                           |
| S8  | Reopen worked on any shop                                        | Fixed: only a closed shop reopens, or a closing shop cancels its close; anything else is 409. Test F13.                                           |
| S9  | Sign-up step 3 failed on a stale lead id                         | Fixed: CompleteRegistration uses the lead the server claimed. Test F17.                                                                           |
| S10 | Changing the pay-to details was not logged                       | Fixed: the audit row keeps before and after, and the founder gets an email. Test F20.                                                             |
| S11 | Today's funnel counted test PageViews                            | Fixed: only real visits count. Test F19.                                                                                                          |
| S12 | The same old receipt photo could be sent again                   | Half fixed: the owner must type the reference number again (6 to 40 characters). Flagging a photo used before needs a file hash: later.           |
| S13 | Send set-password code was not audited                           | Fixed: audit row `shop.owner_code`.                                                                                                               |
| S14 | No "Not yet" for a go-live request                               | Fixed: Not yet with what to fix: a Billing line, an email, an Activity line, and back to Setting up.                                              |
| S15 | Delete-account requests never showed in Super Admin              | Fixed: a Needs you item "Wants their account deleted" (last 90 days).                                                                             |
| S16 | No way to fix a payment approved by mistake after Undo           | Fixed: Void with a reason on the panel's payment list; only its days come off, unsent Meta events are skipped, the owner gets an email.           |

## Later

L5 (help end row for the old session) and L6 (one open help session) were fixed with M3. L1 to L4 and L7 to L10 stay for later, unchanged from the report.
