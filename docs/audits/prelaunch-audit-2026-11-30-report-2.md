<!-- Copy of the Claude Doc https://claude.ai/artifact/XhMfY2fkJZSyCW5unirgBh as of 2026-11-29. Screenshots stay in the Claude Doc. What was fixed: prelaunch-audit-2026-11-30.md. -->

# Pre-launch audit, Report 2: flows and Super Admin UI/UX plan

2026-11-30 · Juan Miguel Morales

## Summary

I ran the real API, storefront and dashboard together on the seeded test shops and opened 215 pages at 390 and 1280 px. A customer order went all the way through on real data. There is no sideways scroll anywhere, and the owner pages hold up with big totals, long names and empty shops.

**Found while running (new since Report 1):**

- **Help mode can't be opened on any real shop.** It is added to Report 1 as must-fix M4.
- **The dashboard always says "Open"** under the shop name, even when the shop is closed, Busy or paused (U1).
- **An unpaid owner gets no warning on Home**, only inside Settings › Plan (U2).
- Smaller: the Today funnel shows "11500%" (U3), test shops look like real shops (U5), the help-mode pill covers content (U7), and the App editor logs a React error (U8).

**Super Admin plan:** keep it inside the dashboard. Use more of what is already installed (Data Grid, Timeline, Stepper, charts, ReUI Badge), and add one Super Admin section to the existing `/kit/dashboard` page. Sections 4 to 7 have 2 or 3 options per page with my pick. Nothing is built until you choose.

## Flows run on the real API

The staging links can't be opened from the cloud, so I ran the real NestJS API, storefront and dashboard locally, on the seeded test shops (Report 1, section 6). Every screen below reads from the API, not sample data.

| Flow                                           | How I ran it                                                                                       | Result                                                                                                                                                            |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-up, email code, trial, pay, approve, live | Through the API for 20 shops (seed script) and the existing tests                                  | Works. The UI sign-up form was not clicked through (assumed).                                                                                                     |
| Customer order                                 | Storefront at 390 px: QA Kanto Smash, Add, Checkout, Pickup, name and phone, Place order           | Works: receipt opens, the order reaches the database as "placed".                                                                                                 |
| Sold out                                       | Onion Rings on QA Kanto Smash                                                                      | Works: its Add button is greyed out.                                                                                                                              |
| Closed shop                                    | QA Tala Apparel at 4:30 AM                                                                         | Works: "Closed · Opens 10 AM" on the storefront.                                                                                                                  |
| Stamps, reward, redeem, cancel                 | Seed script plus audit test B2                                                                     | Works through the API; reward give-back happens once.                                                                                                             |
| Owner pages                                    | 22 owner pages for a food shop and a retail shop, plus empty-menu, unpaid and stuck-in-setup shops | All load. Only the App editor logs a React error (section 3).                                                                                                     |
| Super Admin                                    | All 5 pages, the shop panel, Open as owner                                                         | Tracking fails (Report 1, M1). **Open as owner can't be used on any real shop** (Report 1, M4).                                                                   |
| Uploads                                        | GCash proof upload in the seed                                                                     | Works with local storage.                                                                                                                                         |
| Emails                                         | Recorded, not sent (no Resend here)                                                                | Each email was queued with the right type (assumed it sends on staging).                                                                                          |
| Push                                           | Not run                                                                                            | Needs the live domain and Part D keys.                                                                                                                            |
| Sample data in a live build                    | Code read                                                                                          | Safe: "Look around with sample data" only shows in development or preview builds that are on sample data, and a production build on sample data refuses to start. |

**Also seen while running:** after many logins in a row, one more login was refused. That is the login rate limit working (assumed, not proven).

## UI findings, page by page

I opened 215 pages: 22 owner pages for a food and a retail shop, empty-menu, unpaid and stuck shops, all 5 Super Admin pages, and 8 storefront pages for 8 shops. Each at 390 and 1280 px, with dark mode for Super Admin and the food shop. There was **no sideways scroll on any page**. The only console errors are the ones listed below.

### Must fix before launch

| #   | What                                                                                                                                                | Where                                                                     | Fix                                                                                                      | Status                                                                          |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| U1  | The sidebar always says **"Open"** in green under the shop name, even when the shop is closed by its hours, Busy or paused. The word is fixed text. | `apps/dashboard/src/app/shell/app-sidebar.tsx:146` ( `words.shell.open` ) | Show the real state: Open, Closed · Opens 10 AM, Busy, Paused. Use the same rule as the storefront.      | Verified (QA Tala Apparel: storefront "Closed · Opens 10 AM", dashboard "Open") |
| U2  | An unpaid owner's Home says nothing about the plan. Only Settings › Plan says "Your shop pauses Fri 4 Dec".                                         | Owner Home                                                                | A banner on Home when the trial ends in 3 days or less, the plan is due, unpaid or paused, with Pay now. | Verified (QA Plan Overdue)                                                      |

### Should fix

| #   | What                                                                                                                                             | Where                                      | Fix                                                                                                                                                                         | Status                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| U3  | Today's funnel shows "11500%" and every bar is full. The percentages go over 100 when visits are fewer than leads, and the bars stop at the top. | `features/admin/screens/today.tsx:382-415` | Scale bars to the biggest step, and hide any percentage over 100.                                                                                                           | Verified                                        |
| U4  | Tracking's error says "Check your connection" and "Something went wrong on our end" at the same time.                                            | Tracking error state                       | One message: "Couldn't load Tracking. Try again."                                                                                                                           | Verified                                        |
| U5  | Test shops look like real shops everywhere in Super Admin: no Test badge, and counted in chips and Needs you.                                    | Shops, Today, Payments                     | Test badge, plus a "Show test shops" switch (option A in section 6).                                                                                                        | Verified                                        |
| U6  | The shop panel's main actions sit below the fold behind a "More below" pill.                                                                     | Super Admin shop panel                     | Sticky footer with Open as owner and Record a payment.                                                                                                                      | Verified                                        |
| U7  | The help-mode pill floats over page content (the Home chart, the Payments form).                                                                 | `app/shell/support-banner.tsx`             | Make it a top bar (section 6, help mode A).                                                                                                                                 | Verified                                        |
| U8  | The App editor logs a React error on every load: "called use() to suspend … but did not call use() when it finished". The page still works.      | `/editor` on the API                       | The stack points to TanStack Router's lazy loading of the E ditor p age, not our editor code. Check a production build first; if it only happens in development, leave it . | Verified on the API; not checked on sample data |
| U9  | A storefront with no menu items shows only Shop info, with no message for customers.                                                             | QA Empty Menu                              | An empty state: "This shop is adding its menu. Check back soon."                                                                                                            | Verified                                        |

### Later

- **U10:** the storefront home sometimes logs a hydration mismatch (QA Tala Apparel, QA Empty Menu at 390). It did not come back in 3 retries. This is the known React #418 issue, not new.
- **U11:** the sample pack adds a dated announcement ("All Saints' Day … 2 Nov") that is already past. Owners who start with samples get old news (assumed: it comes from the pack).
- **U12:** if an owner renames the prize item, the stamp card keeps the old prize name (`stamp_cards.reward_title` is a copy). Show a hint when renaming (assumed: seen after a rename by SQL).
- **U13:** Payments and Shops rows are hand-styled instead of `Item` (section 4).

### What looked good

- Owner pages on real data: big totals (₱35,442 order, 99 × 2 lines), long names, sold out, the Board and members all fit at 390.
- Retail words switch correctly (Products, not Menu).
- The storefront closed, paused and Not found states are clear.
- Super Admin dark mode works on all 5 pages.

## Components: what we have and what Super Admin uses

**Installed today** (from `docs/components.md`, 83 files in `packages/ui/src/components`):

| Library           | Parts                                  | Examples                                                                                                             |
| ----------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| shadcn on Base UI | about 46                               | button, card, dialog, sheet, drawer, table, tabs, toggle group, sidebar, field, input, item, empty, chart, calendar  |
| ReUI              | about 39 (data grid counts as several) | badge, alert, data grid, timeline, stepper, icon tile, kanban, frame, number field, event calendar, sortable         |
| DiceUI            | about 24                               | banner, status, stat, scroller, mask input, file upload, cropper, gauge, circular progress, avatar group, action bar |
| Magic UI          | 11                                     | number ticker, border beam, animated list, marquee, word rotate (small delights only)                                |
| Opensource UI     | 5                                      | thermal receipt, booking slot calendar, week strip calendar, add to cart, like toggle                                |
| evilcharts        | 5                                      | the Home charts                                                                                                      |
| Our compositions  | about 44                               | PageHeader, ResponsiveDialog, ResponsiveSheet, AsyncButton, CopyButton, InfoList, notify                             |

**What Super Admin uses now** (24 parts, verified with a search of `apps/dashboard/src/features/admin`): Button, Card, Field, Input, Skeleton, Switch, ToggleGroup (the filter chips), plain Table (Payments on a computer), Item (Today rows), plain Badge, Tabs, Stat, Progress (funnel), Scroller, RadioGroup, MaskInput, plus our PageHeader, AsyncButton, notify, CopyButton, ResponsiveSheet, ResponsiveDialog and InfoList. The help-mode bar uses the DiceUI Banner.

**What the owner pages use that Super Admin doesn't:** ReUI Badge (32 places), Data Grid (Orders list), Timeline (order steps), Icon Tile, ReUI Alert, Stepper, Empty, Avatar, Dropdown Menu, Status, the charts, Circular Progress and Gauge.

**Hand-written pieces in Super Admin (need a fix or your OK):**

- The Shops list row (`features/admin/screens/shops.tsx:255`) and the Payments phone row (`payments.tsx:105`) are hand-styled buttons that copy the Item look. Today already does it the right way with `Item`. Fix: switch both to `Item`.
- The funnel card (`today.tsx:382`) is our layout around the installed Progress. That's allowed (a composition), but it has a bug, see section 3.

**Duplicates to settle (two parts doing one job):**

| Job           | Super Admin uses           | Owner pages use      | Pick                                                                   |
| ------------- | -------------------------- | -------------------- | ---------------------------------------------------------------------- |
| Status pill   | plain shadcn Badge         | ReUI Badge           | ReUI Badge everywhere, so a "Paid" pill looks the same on both sides   |
| Big list      | plain Table                | ReUI Data Grid       | Data Grid for Shops and Payments on a computer (sort, paging, columns) |
| Warning strip | Banner (help mode), Notice | ReUI Alert, Banner   | Banner for page-wide bars, ReUI Alert inside a card                    |
| Select        | NativeSelect, Select       | both                 | NativeSelect on phones, Select only when it needs search               |
| Scroll box    | Scroller                   | ScrollArea, Scroller | Scroller                                                               |

**Installed but unused in Super Admin, and a good fit:** Data Grid (Shops, Payments), Timeline (Activity tab and the audit log), Stepper (a shop's road: signed up, set up, asked, live, paying), Icon Tile and Stat (number cards), the charts (Tracking and money by month), Empty (each list's empty state), Status (dot plus word), Kanban (a board of shops by stage, option B below).

## What other admin panels do (live research)

I searched current guides and product docs on 2026-11-30. The points below are what several sources agree on. Mobbin and Dribbble block the cloud browser, so I could not pull screenshots from them.

**Home page (our Today).** Stripe's Home is described as the place for performance charts plus the items that need attention, with cards you can add or remove (Stripe docs). Our Today already has both. What's missing is a small chart of money over time.

**Big lists (our Shops and Payments).**

- Keep the active filters visible as chips, each removable, with a Clear all (SaaS UI filtering patterns).
- Put the filters in the address so a refresh or a shared link keeps them (Koder index filters spec).
- Saved views (name + filters + sort) help once a list is long. Keep the names plain, like "Payments waiting" (AppMaster on saved views, Basis design system).
- When a filter finds nothing, show an empty state with a Clear filters button.

**Help mode (impersonation).** The same guardrails come up again and again (AppMaster guardrails, Makerkit impersonation, WorkOS, Clerk):

- A bar on every page while helping, in a strong warning colour, naming the shop, with a Stop button.
- A reason picked before starting.
- A time limit that ends the session even if you forget.
- Every change logged under the admin's name.
- Tell the user it happened.
- Lock the risky actions.

We already do almost all of this (60-minute limit, reason, audit log, a Billing chat line, a lock list). The gaps are the two unlocked actions (Report 1, S5) and the bug that stops help mode opening at all (Report 1, M4).

**Assumed, not verified:** I did not log in to Stripe, Shopify or Lemon Squeezy admin panels. These points come from their docs and from design guides.

## Super Admin: options per page

Every option uses only installed parts. Nothing is built until you pick. ★ = my pick.

### Today

Now: a "Needs you" list (14 rows in the test data), 4 number cards and a funnel. On a phone the numbers sit below all 14 rows.

- **A ★ Group the list, numbers first.** Group Needs you by kind (Payments to check 6, Go live 1, Unpaid 1, Due soon 4, Stuck 1), each group folding open (Collapsible + ReUI Badge count). Put the 4 numbers on top as a 2 by 2 grid on phones (Stat + Icon Tile). Add one small "Money by month" bar chart (installed charts). Fix the funnel (section 3). _Why:_ Stripe-style "what needs me + how am I doing", and one thumb-scroll on a phone.
- **B Inbox.** One queue with tabs "To do" and "Done today", and the numbers moved to Tracking. Faster for daily triage, but you lose the health check at a glance.
- **C Cards you arrange.** Stripe-like add and remove cards. Too much work for launch.

### Shops

Now: one card per shop, 136 in one long page (no paging), chips for each state, a side panel.

- **A ★ Cards on phone, Data Grid on computer.** On a computer: columns Shop, State, Paid or trial until, Orders 7 days, Last active, Came from; sort by any column; 50 per page. Keep the chips, keep them in the address (so Back and shared links work). Hide test shops behind a "Show test shops" switch and give them a Test badge. Phone rows move to `Item`. In the side panel: a Stepper at the top (Signed up, Set up, Asked, Live, Paying), the Activity tab as a ReUI Timeline, and the main actions in a sticky footer instead of "More below".
- **B Board by stage.** ReUI Kanban with a column per stage. Great overview of your pipeline, but poor on a phone, and dragging a card must never change a shop's state, so it would be view-only.
- **C Keep the cards, add paging.** Least work, but sorting stays impossible.

### Payments

Now: "To check" and "All" tabs, a plain table on a computer, cards on a phone, a side sheet to Approve or Reject.

- **A ★ Data Grid plus a "Check next" queue.** Data Grid on a computer (sort by Sent, filter by method). In the review sheet: a big receipt photo, the reference with a "Same reference used before" warning when it repeats, Approve and Reject in a sticky footer, and a "Check next" button so 6 receipts take 6 taps. The button locks while saving (stops double Approve, Report 1 S1).
- **B Full-screen review.** One payment at a time, swipe to the next. Fast, but you lose the list view.

### Tracking

Now: always shows "Couldn't load this" (Report 1, M1).

- **A One page.** Sending switch and Test mode with a Status dot, then results by ad, then the Meta event log with Retry.
- **B ★ Two tabs: "Results by ad" and "Sent to Meta".** Results: a Data Grid by ad (visits, sign-ups, live, paying, money) plus a daily line chart. Sent to Meta: the event log with status badges, Retry and Send test. _Why:_ the two jobs are different (marketing vs. checking Meta works), and each fits a phone.

### Setup

Now: one column of cards, with a Save button.

- **A ★ Same cards, a clear Save bar.** DiceUI Action Bar at the bottom: "Unsaved changes · Save · Undo". Empty GCash and Maya show a placeholder, not "-" (Report 1, S13). On a computer, a small preview of what owners see on their Plan page next to "Where owners pay".
- **B Tabs** (Plan, Pay to, Emails, Sample links). Tidier, but you can't see everything at once, and the page is short anyway.

### Help mode

Now (seen after I switched the demo flag on locally): a small amber pill floating at the bottom, "Helping QA Kanto Smash as owner · 60 min left · Exit". It covers part of the page (the Home chart) and shows the same on every page. The payment account fields stay editable while helping (Report 1, S5). It can't be opened on real shops yet (Report 1, M4).

- **A ★ Keep the top bar, make it unmissable.** Warning colour on every page, the shop name, a live countdown and Exit. Locked buttons show a lock icon and "Locked while you help". On Exit, a short summary: "You changed 3 things", read from the audit log.
- **B Keep today's floating pill, and let it fold smaller.** Less in the way, but easier to forget you are inside an owner's shop.

## Kit page: a Super Admin section

**Recommendation: add a "Super Admin" group to the existing `/kit/dashboard` page, not a separate kit.** Super Admin uses the same theme, sidebar, tokens and parts as the owner dashboard. A separate kit would copy the frame and drift. Today `/kit/dashboard` has an Admin area with only one entry (Billing chat, `features/kit/admin-primitives.tsx`).

**What the section would show** (all on sample data from `packages/data` mocks, light and dark, phone and computer):

- Every status badge: shop stage, plan state, payment state, flags, and the new Test badge (one place to check colours, icons and words).
- A Needs you row of each kind, with its action button, and the grouped version from Today option A.
- The number cards and the fixed funnel.
- A shop row as `Item` (phone) and the Shops Data Grid (computer), including empty, loading and error.
- The shop panel: header with the Stepper, the Activity Timeline, the sticky action footer.
- The Payments review sheet with the receipt, the repeated-reference warning and Check next.
- The Open as owner dialog and the help-mode bar.
- The Setup Save bar.

Each entry names the page that uses it, like the existing kit entries, and `docs/components.md` gets the new reuses in the same commit (AGENTS rule 2).

**Option B, a separate `/kit/admin` page:** only worth it if the section grows past about 15 entries. I don't expect that.

## Screenshots, decisions, assumptions

**Screenshots:** `/mnt/project-files/audits/prelaunch-audit-2026-11-30/`. Names follow the pattern `<who>-<page>-<width>-<light|dark>.jpg`, for example `admin-admin_shops-390-light.jpg` or `qa-tala-apparel-home-1280-light.jpg`. The `flows/` folder has the guest order, the shop panel, the Open as owner dialog and help mode. The palm-tree bubble in the corner is the TanStack developer tool. It only shows in development, not in a real build.

**What I need you to pick:**

- **Super Admin pages.** Reply "all your picks" (Today A, Shops A, Payments A, Tracking B, Setup A, Help mode A), or name the ones you want different.
- **Kit.** A Super Admin section on `/kit/dashboard` (my pick), or a separate `/kit/admin`.
- **Badges.** ReUI Badge everywhere (my pick), so Super Admin and owner pills look the same.

**Suggested order once you say yes:**

- Report 1 must-fix M1 to M4, plus U1 and U2 here, as one small fix batch.
- The should-fix items.
- The Super Admin redesign from your picks, with the kit section in the same commit.

I will post the plan with files before touching code, as AGENTS.md asks.

**Assumptions:**

- I ran everything on a local copy built from the same migration files as the dev database, not on staging.
- The local clock was about 4:30 AM Manila, which is why most shops show Closed.
- Help mode screenshots were taken after I switched `is_demo` on for one local test shop, then switched it back. This was the local copy only.
- I did not click through the sign-up form or push notifications.

**Sources** (research in section 5):

- Stripe dashboard basics
- SaaS UI: filtering and sorting patterns
- Koder: index filters with saved views
- AppMaster: saved views for admin tables
- Basis design system: saved views
- AppMaster: impersonation guardrails
- Makerkit: impersonation
- WorkOS AuthKit: impersonation
- Clerk: support impersonation
