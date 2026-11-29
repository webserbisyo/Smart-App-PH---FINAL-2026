# Pre-launch audit (2026-11-30) and its fixes (T132)

Two reports, then one fix batch (decision T132). The reports are copied here so they stay with the code:

- [Report 1: backend and Super Admin](prelaunch-audit-2026-11-30-report-1.md) (Claude Doc https://claude.ai/artifact/QtHRySSPb9hMTQPt5ZuVn1)
- [Report 2: flows and Super Admin UI/UX plan](prelaunch-audit-2026-11-30-report-2.md) (Claude Doc https://claude.ai/artifact/XhMfY2fkJZSyCW5unirgBh, with the screenshots)

How it was tested: a local Supabase with the same migrations as the dev database, filled by `pnpm --filter @smartapp/api seed:scenarios` (20 test shops: Kanto Smash and Tala Apparel as the main pair, the other demo shops, an empty-menu shop and one shop per plan state). The scenario tests are `apps/api/test/integration/audit-scenarios.test.ts` (13 tests, all pass after the fixes) and `supabase/tests/10_prelaunch_audit.test.sql`. Loading the scenarios into the dev database needs the founder's yes first.

## Report 1: what changed

| #              | Finding                                                                       | Outcome                                                                                                                                                                |
| -------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1             | Tracking page always crashed; "by ad" counted shops per payment               | Fixed: plain full join on the campaign, shops counted once; by ad adds the money column. Test A2.                                                                      |
| M2             | `seed:demo` makes no shops                                                    | Testing gap closed: `seed:scenarios` pushed. Real demo shops on staging stay a by-hand follow-up (the same script with demo slugs and `is_demo`), after a founder yes. |
| M3             | Close at period end hid the shop a day early                                  | Fixed in migration `20261202100000_prelaunch_audit.sql`: open through the last paid day; the nightly job closes it the day after. Test A1.                             |
| M4             | Open as owner greyed out on every real shop                                   | Fixed: on the real API every shop can be opened; on sample data only the demo shops.                                                                                   |
| S1             | Two quick taps on Approve both went through                                   | Fixed: the payment row is locked for the request (`for update`). Test A3.                                                                                              |
| S2             | A real shop could take a demo shop's link                                     | Fixed: the 5 demo slugs and our own names are reserved (same migration). Test A4.                                                                                      |
| S3             | Paying during setup lost the free trial                                       | Fixed (founder Q2, "trial ends just like any other web app"): paid days start the day after the trial ends. Test A5.                                                   |
| S4             | Needs you missed paused shops; numbers didn't match                           | Fixed: a Paused need, test and demo shops left out, counts match. Test A8.                                                                                             |
| S5             | Help mode could change payment accounts                                       | Fixed (founder Q3): `PUT /owner/settings/payments` is `@NotInHelp()`. Sending news was already refused (correction to the report).                                     |
| S6             | Members could not be removed                                                  | Fixed: Remove member on the member panel (`POST /owner/members/:id/remove`), name and contact details erased, the order history kept.                                  |
| S7             | A receipt link could move a guest order onto another card                     | Fixed: the join claims only orders with the member's email, or the token plus the same phone. Test B1.                                                                 |
| S8             | Owner and Super Admin routes accepted shop-page origins                       | Fixed: shop page origins only reach the shop-page paths (`/s/`, member login, maps, push key, track, health).                                                          |
| S9             | Build settings dropped three server values                                    | Fixed in `turbo.json` (build env and pass-through).                                                                                                                    |
| S10            | A half-failed Create a client left the founder stuck                          | Fixed: a failed create deletes the new login; a failed set-password email is logged and the panel has Send set-password code.                                          |
| S11            | Timed jobs ran all shops in one go, with no alert                             | Fixed: each shop in its own savepoint; failures email the founder.                                                                                                     |
| S12            | A shop marked Test later still sent its queued Meta events                    | Fixed: the sender skips test and demo shops at send time.                                                                                                              |
| S13            | Setup filled empty GCash and Maya with "-"                                    | Fixed: empty stays empty, Setup shows a placeholder.                                                                                                                   |
| L4             | Real shops hidden from Google                                                 | Fixed (founder Q4): live real shops are indexed in production; demo, test and closed shops stay noindex.                                                               |
| L5             | AGENTS.md "Now" was out of date                                               | Fixed.                                                                                                                                                                 |
| L7             | Lists have no paging                                                          | Partly: the Super Admin grids show 50 rows a page. The API still sends the whole list; real paging stays for later.                                                    |
| L1, L2, L3, L6 | Shared rate limits, email in the same save, month drift, batched owner emails | Later, unchanged.                                                                                                                                                      |

Found after the reports (founder's question, 2026-11-29): each press of Next on sign-up step 1 saved a new lead and a new Meta Lead, so someone who quit and came back showed up twice, and stayed in Leads after finishing. Fixed: one open lead per email (`private.save_signup_lead`, unique index `signup_leads_open_email`), step 1 again updates it with no second Lead, finishing claims it by the confirmed email, and existing duplicates are merged. Tests: audit A10 and `supabase/tests/10_prelaunch_audit.test.sql`.

Dropped: a "repeated payment reference" warning. The database already refuses a reference used before (`plan_payments_reference` unique index, `duplicate_reference` 409), so the report's suggestion was not needed.

## Report 2: what changed

| #          | Finding                                                   | Outcome                                                                                      |
| ---------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| U1         | Sidebar always said "Open"                                | Fixed: Open, Busy, Paused or "Closed · Opens 5 PM", from the same rule as the storefront.    |
| U2         | No plan warning on the owner's Home                       | Fixed: a banner for the trial's last 3 days, due, unpaid or paused, with Pay now.            |
| U3         | Today's funnel showed "11500%"                            | Fixed: bars scale to the biggest step; no percent when a step is bigger than the one before. |
| U4         | Tracking showed two error messages at once                | Fixed: one message with Try again.                                                           |
| U5         | Test shops looked like real shops                         | Fixed: Test badge, hidden from lists unless "Show test shops", left out of Needs you.        |
| U6         | Shop panel actions below the fold                         | Fixed: the main action sits in the panel's sticky footer.                                    |
| U7         | Help-mode pill covered content                            | Fixed: a full-width warning top bar; Exit says how many changes were made.                   |
| U8         | Editor logs a use() warning                               | Checked: see decisions T132.                                                                 |
| U9         | Empty storefront showed only Shop info                    | Fixed: "This shop is adding its menu. Check back soon." on Home and Menu.                    |
| U13        | Hand-styled rows in Payments and Shops                    | Fixed: `Item` rows on phones, the ReUI Data Grid on tablet and laptop.                       |
| U10 to U12 | Hydration flake, old sample announcement, prize name copy | Later, unchanged.                                                                            |

The Super Admin UI picks (all approved): Today A, Shops A, Payments A, Tracking B, Setup A, Help mode A, a Super Admin section on `/kit/dashboard`, ReUI Badge everywhere. Details in decisions T132 and `docs/components.md`.
