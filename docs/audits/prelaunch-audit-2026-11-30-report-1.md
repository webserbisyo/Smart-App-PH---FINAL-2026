<!-- Copy of the Claude Doc https://claude.ai/artifact/QtHRySSPb9hMTQPt5ZuVn1 as of 2026-11-29. What was fixed: prelaunch-audit-2026-11-30.md. -->

> **Correction (T132):** S5 said sending news was open in help mode. It was not: `OwnerNewsService.save` already refused a send while helping (a draft is allowed). Only the payment accounts were open, and they are now locked.

# Pre-launch audit, Report 1: backend and Super Admin

2026-11-30 · Juan Miguel Morales

## Summary

The backend is in good shape overall. Every existing API and database test passes, shop isolation holds, and the Super Admin second step (TOTP) is in place. I found **4 things to fix before launch**, **13 to fix soon**, and **7 for later**.

**How I tested.** The staging links can't be opened from the cloud, so I started a local copy of the database with the exact same migrations as the dev database. I wrote a repeatable seed script that fills it with 20 test shops: Kanto Smash (food) and Tala Apparel (retail) as the main pair, the other 3 demo shops, an empty-menu shop, and one shop for every plan state. It also adds members in every stamp state, orders in every status, and sign-up leads. Then I wrote 12 scenario tests. Each one checks what _should_ happen, so a failing test is a finding.

**The 4 must-fix items, in plain words:**

- The Super Admin **Tracking page always crashes** (server error), and its "by ad" numbers would be counted too high even after the crash is fixed.
- `seed:demo` **creates no shops**, so staging has nothing real to click through. The new seed script fills that gap.
- **Close at period end hides the shop one day early**: on the owner's last paid day the shop already shows Not found.
- **Help mode can't be opened on any real shop**: the Open as owner button stays greyed out outside the sample data.

Verified means I ran it and saw the result. Assumed means I read the code but could not run it here.

## Must fix before launch

### M1. Tracking page always crashes, and "by ad" counts run high

- **What:** The Tracking query joins sign-ups to shops with a `full join ... is not distinct from`, and Postgres refuses that kind of join. So opening Tracking, saving tracking settings, Retry and Send test all return a server error (500). Saving tracking settings is rolled back too, so the switch never sticks. Even after the join is fixed, the query adds approved payments with a left join, so a shop with 3 payments is counted 3 times in "signed up" and "live".
- **Where:** `apps/api/src/platform/admin-reader.ts:682` (byAd).
- **Repro:** Sign in as Super Admin, open Tracking. Or run audit test A2.
- **Fix:** Use a plain `full join ... on l.campaign = s.campaign` with `coalesce(campaign, '')` on both sides, and count shops with `count(distinct tenant_id)`, or sum payments in a sub-query first.
- **Status:** Verified (A2 fails with 500; the Postgres error message is "FULL JOIN is only supported with merge-joinable or hash-joinable join conditions").

### M2. The demo seed creates no shops

- **What:** `seed:demo` only creates or updates the 5 demo owner logins and the Super Admin flag. It never makes a shop, a menu, members or orders, and nothing ever sets `is_demo`. Its `demo_shop` login tag is never read. So staging has no data to test the flows on, and the demo shop links show Not found against the real API.
- **Where:** `apps/api/scripts/seed-demo-accounts.ts`.
- **Repro:** Run `pnpm --filter @smartapp/api seed:demo` on an empty database, then count rows in `tenants`: 0.
- **Fix:** Push the new `seed:scenarios` script (section 6) for testing. Separately decide how real demo shops get made on staging (the same script with demo slugs and `is_demo = true`).
- **Status:** Verified.

### M3. Close at period end hides the shop one day early

- **What:** When the founder closes a shop "at period end", `closes_on` is set to the last paid day. The shop lookup only shows a shop while `closes_on > today`, so on the last paid day itself customers already get Not found. The nightly close job uses `closes_on < today`, so the two rules disagree by one day.
- **Where:** `apps/api/src/platform/admin.service.ts:376-378`, `supabase/migrations/20261117100000_platform_core.sql:312`, `apps/api/src/platform/plan-jobs.ts:85`.
- **Repro:** Audit test A1: a shop paid until today, closed at period end, then open its page: 404.
- **Fix:** In a new migration, change `tenant_by_slug` to `closes_on >= today`. (Or store the day after the last paid day; the migration is cleaner.) Needs your yes because it is a schema change.
- **Status:** Verified.

### M4. Help mode can't be opened on any real shop (found while running the app)

- **What:** The "Open as owner" button stays greyed out with "This sample shop has no demo menu. Try one of the 5 demo shops." The dashboard only allows help mode when `hasDemoData` is true. On the real API that value is `is_demo`, which no real shop has (and nothing sets). So on staging and live you can never help a shop, which is your main support tool.
- **Where:** `apps/dashboard/src/features/admin/dialogs.tsx:743-751`, `apps/api/src/platform/admin-reader.ts:308`.
- **Repro:** Super Admin > Shops > QA Kanto Smash > Open as owner: the button is disabled.
- **Fix:** Apply the demo-menu rule only on sample data (mock or preview builds). On the API, always allow it.
- **Status:** Verified in the running app (screenshot in Report 2).

## Should fix soon

### S1. Two quick taps on Approve both go through

- **What:** Approve reads the payment, checks it is pending, then updates it. Two taps at the same moment both pass the check. You get 2 "approved" chat lines and 2 audit rows. Paid days are not doubled (verified), but the owner's chat and the Activity list look wrong.
- **Where:** `apps/api/src/platform/admin.service.ts:135-139` (reviewPayment).
- **Repro:** Audit test A3 sends two approves at once: both return 200.
- **Fix:** Lock the row first (`select ... for update`) or update `where status = 'pending'` and stop when no row changed. Also disable the button while it is saving.
- **Status:** Verified.

### S2. A real shop can take a demo shop's link

- **What:** The 5 demo links (kanto-smash, tala-apparel, and so on) are not in the reserved list. A real owner who signs up as "Tala Apparel" gets `tala-apparel` and then shows the demo's icons and is pre-built like a demo page.
- **Where:** reserved slugs in the platform migration; `apps/storefront/src/features/install/shop-icons.ts`; `apps/storefront/src/app/[shop]/(shop)/layout.tsx:30-40`.
- **Repro:** Audit test A4.
- **Fix:** Add the 5 demo slugs to `reserved_slugs` in a new migration (needs your yes).
- **Status:** Verified.

### S3. Paying during setup loses the free trial

- **What:** An owner can send a payment before going live. When they go live, the trial is not added on top, so they get 30 paid days and no 14-day trial.
- **Where:** `apps/api/src/platform/owner-plan.service.ts:69` (submitPayment) and the go-live trial rule in `packages/core/src/rules/platform.ts`.
- **Repro:** Audit test A5.
- **Fix:** Your call (see section 7): either hide Pay until the shop is live, or start paid days after the trial ends.
- **Status:** Verified.

### S4. Needs you misses paused shops, and the numbers don't match

- **What:** A shop paused for not paying is not listed in Today's "Needs you". Also, the Shops page chips count test shops while Today leaves them out, so the two pages show different totals. The Needs list includes test shops.
- **Where:** `apps/api/src/platform/admin-reader.ts` (today and shops queries).
- **Repro:** Audit test A8; compare Today vs Shops on the seeded data.
- **Fix:** Add paused (`overdue`) shops to Needs; leave test shops out of both, with a "Show test shops" filter.
- **Status:** Verified.

### S5. Help mode can change payment accounts and send news

- **What:** In help mode the founder should not be able to change money details or message an owner's members. `PUT /owner/settings/payments` and `POST /owner/news` have no NotInHelp lock. The code comment says sending news is locked, but only the test send is.
- **Where:** `apps/api/src/settings/settings.controller.ts:78`, `apps/api/src/members/news.controllers.ts:63`, comment in `apps/api/src/auth/decorators.ts`.
- **Fix:** Add `@NotInHelp()` to both (your call: section 7).
- **Status:** Verified by reading; not run.

### S6. Members can't be removed

- **What:** Every query hides rows with `erased_at`, but nothing ever sets it. A customer who asks to be deleted (Data Privacy Act) can't be removed by the owner or by you.
- **Where:** `erased_at` columns; planned in `docs/blueprints/phases-4-6.md` task 4.
- **Fix:** Build the planned Remove member action before the first paying shop.
- **Status:** Verified (no code sets it).

### S7. A receipt link can move a guest order onto someone else's card

- **What:** When someone joins, guest orders are linked by receipt token **or** by email. Anyone holding another person's receipt link can join and pull that order (and its stamps) onto their own card.
- **Where:** `apps/api/src/public/members.service.ts:118-122`.
- **Repro:** Audit test B1.
- **Fix:** Link by token only when the order's phone or email matches the joiner.
- **Status:** Verified.

### S8. Owner and Super Admin routes accept shop-page origins

- **What:** The Origin check and CORS allow any `<slug>.webserbisyo.com` for every route, including owner and admin routes. Cookies are host-only so this is not an open door today, but it widens what a broken shop page could reach.
- **Where:** `apps/api/src/auth/origin.guard.ts:24-34`, `apps/api/src/configure-app.ts`.
- **Fix:** Allow shop origins only on `/public/*` and member routes.
- **Status:** Assumed risk (read the code; no attack run).

### S9. Build settings drop three server values

- **What:** Turbo strict mode only passes `NEXT_PUBLIC_*` and `VITE_*` to builds. The storefront also reads `SERVER_READ_SECRET`, `STOREFRONT_REVALIDATE_SECRET` and `VERCEL_GIT_COMMIT_SHA`, which is the warning you saw. They are read when the server runs, so I expect no harm today, but Turbo's cache can't see them.
- **Where:** `turbo.json:10`, `apps/storefront/src/server/env.ts`.
- **Fix:** Add them to `passThroughEnv` for the storefront build. `ENABLE_EXPERIMENTAL_COREPACK` is a Vercel setting and can be ignored.
- **Status:** Warning verified; no runtime harm is assumed.

### S10. Create a client: a half-failed create leaves you stuck

- **What:** The login is made first, then the shop, with no undo between them. If the shop step fails, the email is taken and a second try only says 409. If the set-password email fails after the shop is made, you see an error even though the shop exists.
- **Where:** `apps/api/src/platform/admin.controller.ts:128-175`.
- **Fix:** If the shop step fails, delete the new login. Add a "Send set-password code again" button on the shop page.
- **Status:** 409 verified (A9); the failure paths are assumed from reading.

### S11. Timed jobs run all shops in one go, with no alert

- **What:** Reminders, closing and the daily summary each run every shop inside one transaction. One bad shop stops the job for everyone, and nobody is told.
- **Where:** `apps/api/src/platform/plan-jobs.ts`.
- **Fix:** One small transaction per shop, and send yourself an alert email when a job fails.
- **Status:** Assumed from reading.

### S12. Marking a shop Test later doesn't stop its queued Meta events

- **What:** The Meta sender only re-checks the global switch. A shop marked Test after its events were queued still sends them to Meta.
- **Where:** `apps/api/src/platform/meta-sender.ts:103`.
- **Fix:** When a shop is marked Test, skip its waiting and queued events, and re-check `is_test` in the sender.
- **Status:** Verified by reading; not run against Meta.

### S13. Setup fills empty GCash and Maya with "-"

- **What:** When no GCash or Maya number is saved yet, the API sends "-" and Setup shows it as a real value. If you press Save without noticing, "-" is stored and owners see "-" as the number to pay to.
- **Where:** `apps/api/src/platform/plan-reader.ts:157-160`.
- **Fix:** Send empty values and show a placeholder instead. Before the first owner pays, fill both numbers in Setup (add this to your by-hand list).
- **Status:** Verified in the running app.

## Later

| #   | What                                                                                                                  | Where                                                 | Fix                                                   | Status              |
| --- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------- | ------------------- |
| L1  | Rate limits live in memory, so each API copy counts on its own and a restart resets them. Fine with one Railway copy. | `app.module.ts` (ThrottlerModule)                     | Move to a shared store when you run 2 or more copies. | Verified by reading |
| L2  | Emails are queued after the save finishes. If the API stops between the two, one email is lost.                       | `apps/api/src/email/` (afterCommit)                   | Write the email row inside the same save.             | Assumed             |
| L3  | Monthly plans drift on short months: Jan 31, then Feb 28, then Mar 28.                                                | `packages/core/src/rules/platform.ts` (extendPlan)    | Keep the first pay day and clamp each month to it.    | Verified by reading |
| L4  | Real shops are hidden from Google (noindex); only demo shops can be found.                                            | `apps/storefront/src/app/[shop]/(shop)/layout.tsx:68` | Your call (section 7).                                | Verified            |
| L5  | AGENTS.md "Now" still says nothing reads the database.                                                                | `AGENTS.md`                                           | Update the line.                                      | Verified            |
| L6  | The Super Admin shop list calls Supabase Auth once per shop for owner emails. Slow past about 100 shops.              | `admin-reader.ts`                                     | Read emails in one batch call.                        | Verified by reading |
| L7  | Shops, Payments and Leads lists have no paging.                                                                       | `admin-reader.ts`                                     | Add pages of 50.                                      | Verified by reading |

## What passed

All of these were run, not just read:

- **Existing tests:** every API unit and integration test and every database test passed on the local copy.
- **Shop isolation:** one owner can't read or change another shop; other shops' pages answer Not found.
- **Duplicate payment reference** is refused with a clear code (`duplicate_reference`, 409).
- **Stale sign-ups (D6):** 181 days old are deleted, 179 days old stay (A7).
- **Reward give-back:** a cancelled order that used the reward returns the stamps exactly once (B2).
- **Big totals:** a huge price times quantity gives a clear answer, never a server error (B3). Lines stop at 99 each and 50 per order.
- **Today numbers:** the live-shop count on Today matches a count straight from the database (A6).
- **Create a client twice:** the second try answers 409 with a code (A9).
- **Super Admin second step:** admin routes refuse a session without the TOTP step.
- **Sample data in production:** the data layer stops the app from starting if a production build is not on the real API, so live builds can't show sample data.

## Seed script and audit tests

Both files are written and tested here. They are **not pushed** yet. They change no app code.

**1. `apps/api/scripts/seed-scenarios.ts`** (run with `pnpm --filter @smartapp/api seed:scenarios`)

- Refuses to run unless the database is the local one or the dev project. It can never touch live.
- Signs up every shop through the real API, so it tests the same paths an owner uses.
- Safe to run again: it first removes its own `qa-` shops and QA logins.
- All shops are marked Test, and their Meta events are skipped, so nothing reaches Meta or your numbers.
- What it makes: `qa-kanto-smash` (food, 6 members from new to reward used, a duplicate phone, orders in every status, COD/GCash/Maya, a payment proof, a scheduled order, a ₱99,999+ order, sold out, a very long name), `qa-tala-apparel` (retail, lunch break, closed the next 2 days), `qa-aqualinis` (Busy), `qa-kape-juan` (paused), `qa-lola-remy` (closed today), an empty-menu shop, and one shop each for trial, trial ending, expired, monthly, 6 months, pending, rejected, cash recorded, due soon, overdue, closing, closed, stuck in setup and asked to go live. Plus 3 sign-up leads (fresh, contacted, 200 days old).
- Ran twice in a row with the same result.

**2. `apps/api/test/integration/audit-scenarios.test.ts`** (12 tests)

| Test | Checks                            | Result now      |
| ---- | --------------------------------- | --------------- |
| A1   | Shop open on last paid day        | Fails (M3)      |
| A2   | Tracking by ad                    | Fails, 500 (M1) |
| A3   | Two Approve taps                  | Fails (S1)      |
| A4   | Demo link reserved                | Fails (S2)      |
| A5   | Trial kept when paying in setup   | Fails (S3)      |
| A6   | Today count                       | Passes          |
| A7   | Stale leads 181/179 days          | Passes          |
| A8   | Paused shop in Needs you          | Fails (S4)      |
| A9   | Create client twice               | Passes          |
| B1   | Receipt link can't steal an order | Fails (S7)      |
| B2   | Reward give-back once             | Passes          |
| B3   | Huge total                        | Passes          |

The 7 failing tests turn green as each fix lands. Until then they would make CI red, so I suggest pushing them marked as "known failing" (`it.fails`) and flipping each one when its fix is done.

## Decisions and next steps

**What I need from you:**

- **Push the seed script and the 12 tests?** Yes or no. They go to the branch `claude/project-thread-92ojcd`, with the 7 failing ones marked known-failing so CI stays green.
- **S3, paying during setup.** (a) Hide Pay until the shop is live (my pick: simplest, and the trial is the selling point), or (b) let them pay and add the paid days after the trial.
- **S5, help mode.** Lock payment accounts and Send news while you are helping a shop? My pick: yes, lock both.
- **L4, Google.** Should real shops show up on Google? My pick: yes, show live paid shops and keep test and closed shops hidden.

**After your answers:** the fixes in sections 2 to 4 are app code, so I will list them as one plan for your OK before touching anything. M3 and S2 need a new migration, which also needs your yes.

**Next in this thread:** Report 2, the flows on the seeded shops, screenshots at 390 and 1280 in light and dark, and the Super Admin UI/UX plan with options.

**Assumptions:**

- The local database matches the dev database because both use the same migration files. I did not read the dev database itself.
- Railway and Vercel behaviour (one API copy, env at runtime) is from the docs and the repo, not watched live.

**Sources:**

- Turborepo: using environment variables (strict mode, passThroughEnv)
- Vercel: environment variables in CI
- Vercel community: system env vars not set in Turborepo builds
