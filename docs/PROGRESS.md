# Progress

One line per task: `- [x] T<nn> name (PR #n)`. No logs here; details live in the PR.

From Phase 4 each area has two ticks (decision T102, copied from the Stays project):

- **UI approved**: every screen of the area works on sample data (mock adapter), checked on a phone and a computer with a food and a retail shop.
- **Done**: the same screens work on the dev database through NestJS (adapter switched to `api`, contract tests pass for both adapters, the area's e2e passes). Only Done counts as finished.

A short view of this page, with links, is the "Smart App PH: Start here" Claude Doc; this file wins if they differ.

## Phase 0: Foundation

- [x] T01 Monorepo, docs, auth migration, demo accounts, login and sign up (PR #5)
- [ ] T01b Google sign-in (moved to MVP B, T164)

## Phase 1: Kit and shell

- [x] T02 Tokens, fonts, planned components, `/kit` page
- [x] T02a Demo images and icons
- [x] T02b /kit library examples
- [x] T03a Shop packs and rules
- [x] T03b Mock store, adapters and hooks
- [x] T04 Storefront shell
- [x] T05 Dashboard shell (PR #6)

## Phase 2: Storefront screens (mock)

- [x] T06 Shop home (PR #16)
- [x] T07 Menu and item sheet (PR #16)
- [x] T08 Basket (PR #16)
- [x] T09 Checkout and location (PR #16)
- [x] T10 Receipt (PR #16)
- [x] R Storefront redesign: theme, glass shell, Home, Menu, basket, checkout, receipt (PR #17, replaces #16)
- [x] R Storefront polish: sliding pill dock, logo chip, Shop info sheet (decisions R20, R21)
- [x] T11 My orders (PR #18)
- [x] T12 Rewards and account (PR #18)
- [x] T13 Install as an app (PR #18)
- [x] T14 Privacy and system pages (PR #18; the Lighthouse table is still to fill by hand in Chrome DevTools)
- [x] R Storefront polish round 2: avatar picker and photo crop, Be a Suki, banners with words, receipt ticket, printer, proof preview, order chat, toasts, motion (decisions R22 to R42; pushed to `main`)
- [x] R Storefront round 3, batch 1: the founder's bug list (zoom, copy check, Save image, pinned Save, dock and back on the order page) and audit fixes (decisions R43 to R45)
- [x] R Storefront round 3, batch 2: vertical order steps with icons, pull to refresh (decisions R46, R48)
- [x] R Storefront round 3, batch 3: JS budget check in CI, saved copy first in the app, splash in the shop's colour, demo hours (decisions R47, R49 to R51)

## Phase 3: Dashboard screens (mock)

- [x] T15a Menu page part 1: items list, add-ons, categories, and item editor
- [x] T15b Menu page part 2: grid and table views, bulk actions, and category icons
- [x] T41 Menu page UX round: simpler list, editor, sizes and versions, add-ons (retested as a food and a retail owner)
- [x] T42 Final Menu page polish: category form, photos and crop, samples banner, bulk actions, editor errors (retested as a food and a retail owner)
- [x] T43 Dashboard feedback (toasts, Save spinner and check, Copied) and Menu Archived filter with Restore and Delete forever
- [x] T46 Reusable variants and independent choice pricing: Variants tab, templates, option deltas, and 3-choice support (decision T46, pushed to main)
- [x] T47 Menu flows stay in place: Save stays, nested create returns to the item, list memory, Back, Undo on Discard (decision T47, pushed to main)
- [x] O1 Orders: data, rules and mock data (decisions T48 to T53, pushed to main)
- [x] O2 Orders parts installed and on /kit
- [x] O3 Orders Now board, ticket and detail
- [x] O4 Orders Scheduled, History, Change time
- [x] O5 Orders Kitchen view, print and Find order
- [x] O6 Storefront scheduling, item notice and limits
- [x] Orders v2: one page with Board and List, order panel, live drag, stage colours (decisions T54 to T56)
- [x] Members page: list and groups, member panel with one-tap stamp and Undo, Stamp card and Prizes tabs, Card progress chart (decisions T57 to T60; 4 parts pushed to main 2026-11-05)
- [x] Members polish: stat cards, story line, motion moments, Member sales, week ring, Top suki, counter feed, milestones, first-day start (decisions T61 to T63; pushed to main 2026-11-05)
- [x] Settings page: Your shop, You, Plan and storage (decisions T64 to T68; 4 parts pushed to main 2026-11-05)
- [x] Home page: today desk and trends, Insights hidden for launch (decisions T69 to T71; 3 parts pushed to main 2026-11-06)
- [x] Editor: live preview of the real shop page, parts list, draft and Publish, logo colours and Color Picker, banners, announcement (decisions T72 to T75; 4 parts pushed to main 2026-11-06)
- [x] Editor style designer: Pick a style from the logo, Fine-tune any page, card and button colour, logo trim, shape and white removal (decision T76; 3 parts pushed to main 2026-11-06)
- [x] Final polish of every page: Home charts, scroll hints and touch sizes, phone editor dock, fonts, customer avatars, payment photo chat, page-by-page fixes (decisions T77 to T82; 7 parts on main)
- [x] Money cards: Paid, To check and Not paid yet bar, one ring per payment place, up to 3 banks from a bank list, checkout asks which bank (decision T84; pushed to main 2026-11-12)
- [x] Scheduled orders calendar: customer-coloured calendar cards with photos, What to make, phone List / 3 days / Month, Change time inside the order panel, shared day and time chips (decision T85; pushed to main 2026-11-12)
- [x] Orders calendar v2: week board with orders stacked by time, Week / Day / Month on every screen, Go to date, Change time with a month and time tabs, moves up to 60 days ahead (decision T86; pushed to main 2026-11-13)
- [x] Order chat for the owner: Order | Chat tabs, Approve / Not approved at the bottom, Chats list with waiting time, guest vs member, seen by the shop, message model ready for live chat (decision T87; pushed to main 2026-11-13)
- [x] Super Admin, sign-up and Meta tracking: /admin (Today, Shops, Payments, Tracking, Setup), 3-step sign-up, go-live approval, Billing chat, Open as owner, ₱399 plan (decisions T88 to T92; frontend with mock data pushed to main 2026-11-14; API and tables in Phase 4)

- [x] Final verdicts: calendar Month tiles, full-height phone panels, customise any face, Editor Opening screen, dashboard manifest, Storage Files, phone audit fixes (decision T93; pushed to main 2026-11-15)
- [x] Opening screen v2: preview holds on the splash, loader for slow pages, App name, logo size and tagline (decision T94; pushed to main 2026-11-15)
- [x] Orders final pass and member faces: List dates and table, Calendar past days and busy colours, type cards, member faces on the account and on orders, join Pick your face (decision T95; pushed to main 2026-11-15)
- [x] Stays adoption: layered neutral dashboard theme, five kit pages, Preview panel and public demo builds, UI skills, brand guard and UI scan, docs map and archive (decisions T97 to T101)
- [x] Push News on sample data: Members › News (write, schedule, results, automatic pushes) with entry points, storefront news box on Join and Notify me, Account Notifications and News, Stop news toast (decision T106; built 2026-11-21, UI waiting for review)
- [x] Prize photo, plan chat and payment QR on sample data: crop step on the shared photo row and a Custom prize photo, Messenger-style Plan › Messages (own scroll, groups, times, avatars, Seen, photos with an optional reference), sample QR for every demo shop and one QR card on checkout and the receipt (decision T107; built 2026-11-21, UI waiting for review)
- [x] Log in and sign-up redesign: sign-up tour on a phone with our sample shops that turns into the owner's own app, slimmer step 1 with the password and a colour on step 2, Log in split screen with Show password, Forgot password with a 6-digit code (decision T108; built 2026-11-21, round 2, final pass and finalize the same day, UI waiting for review)
- [x] Sample shops page: `/samples` on the storefront lists every demo shop with its cover, logo and highlights, to open as a customer or as the owner (decision T109; built 2026-11-22, UI waiting for review)
- [x] Smoothness pass: one short count-up, lists fade in, charts stop measuring labels, matching skeletons, dashboard screens load on demand, storefront hydration fix, UI scan speed check (decision T110; built 2026-11-22, waiting for review)
- [x] New order and editable orders: a simple POS for walk-ins and Messenger (items, Guest or Member, how and when, payment with Paid part), + New order in the middle of the phone dock with Menu in More, Edit order while New, Preparing or Ready with Collect more and Give back, database step 10 (decision T111; built 2026-11-22, UI waiting for review)
- [x] Final verdicts: My App in the sidebar, New order photos and laptop pane, board and List photos, Home Upcoming, phone calendar and Preview pill (decision T113; built 2026-11-24, waiting for review)
- [x] Chat Back to chats and Next waiting on Orders, Stays-style account menu with Appearance, My account, Settings and Log out, Preview pill no longer covers it (decision T112; built 2026-11-22, waiting for review)
- [x] Checkout and Join start fresh: second order fix, pick how you'll order before Place order, booked time and note clear after each order, Join empty after Sign out, empty basket checkout (decision T114; built 2026-11-24, waiting for review)
- [x] Shop status dot on the storefront logo (green open, orange busy, grey closed) with the word under the name, and the closed sidebar's New order + centred (decision T115; built 2026-11-25, waiting for review)
- [x] No more "Something went wrong" flash: the dashboard's own error screen inside the shell (Try again, Go to Home), one quiet reload onto a newer version when a page part is gone, the storefront worker kept for the whole deploy, and a first visit that saves only what the offline page needs (decision T119; built 2026-11-26, waiting for review)
- [x] Audit fixes before the first paying shop, in 4 batches: checkout and menu, pre-live setup (Editor preview, the dashboard's own shop read, Remove samples), counter stamps and the New order prize, plan days, news, help mode locks and shared phones (decision T120; built 2026-11-27, waiting for review)
- [x] Installed apps open on their logo, never a white screen: shop opening screen in the first bytes, PNG icons and launch pictures from a real shop's logo, every iPhone and iPad size, a dashboard opening screen in light and dark, 1 s to 3 s, no delay setting (decision T121; built 2026-11-27, waiting for review)
- [x] iPhone logo screen hand-off: shop launch pictures used (Apple's tag), logo lined up with the picture (no jump), logo-only picture with the name fading in, dots that show, a clean exit and no taps through it (decision T122; built 2026-11-27, waiting for review)
- [x] Launch pictures by tagged address, kept a year, fetched while the iPhone install steps show (decision T123; built 2026-11-27, waiting for the founder's iPhone test)
- [x] Opening back to the T121 version that worked on iPhone, logo position fixed inside the pictures, ready-made demo shop pictures (decision T125; built 2026-11-27, waiting for the founder's iPhone test)
- [x] Toasts and update bar: a toast's button closes it (Undo runs once), Refresh always reloads onto the new version and the bar waits for a tap, Notify me off stops the order's pushes on the server, Busy and Pause on Orders show their state and a toast (decision T124; built 2026-11-27, waiting for review)
- [x] Orders search: phone in any format, finished orders found without dates; storefront announcement strip under the top bar and the iPhone sheet blur after scrolling fixed (decision T126; built 2026-11-27, waiting for review)
- [x] Ordering flow: sold out stopped before checkout, basket line edit, Goes well comes back, one schedule picker for the storefront, Change time and New order, Save QR hover fix (decision T127; built 2026-11-28, waiting for review)
- [x] One month calendar for every booking, "No times left" for today after the last time (decision T128; built 2026-11-28, waiting for review)
- [x] Ordering while closed: one booking rule, last orders, Walk-in and ASAP greyed, closed date ranges, Hour / Minute / AM-PM time picker (decision T129; built 2026-11-29, waiting for review)
- [x] New version bar no longer loops: version from the shop app's files, Refresh waits for the new version, one bar per version (decision T130; built 2026-11-28, waiting for review)
- [x] Printed order ticket laid out for the kitchen, paper size per device (80 mm, 58 mm, A4) (decision T131; built 2026-11-30, waiting for review)
- [x] Pre-launch audit fixes: every must and should fix from both reports, Super Admin pages rebuilt on the installed grid, stepper, timeline, badges and charts, help mode top bar, the sidebar's real open state, the owner's plan banner, empty menu message (decision T132; built 2026-11-29, waiting for review)
- [x] Demo shop login no longer traps on sign-up: Log out on sign-up step 2 and the top link, a demo login without a shop gets its own message, login errors per code, the 5 demo shops loadable on staging (decision T133; built 2026-11-30, waiting for review)
- [x] Super Admin final audit fixes: every must and should fix (Today, Delete forever, help mode per tab, Undo and Void, Not yet, Cancel closing, receipt numbers, retried writes once, test code) (decision T134; built 2026-11-30, waiting for review)
- [x] Sign-up order You, Email code, Your shop + password; no dead ends after a reload, a retry or a double tap; Continue sign-up on Log in (decision T135; built 2026-11-30, waiting for review)

## Phase 4: Backend, area by area

Order of areas: login first, then shops and settings, catalog, orders and payments, members and stamps, reports (`A-mvp.md` section 3). How to switch an area: the `smartapp-integration` skill, section 3. The phase-by-phase map from here to the first paying shop (proposed 2026-11-20): `blueprints/launch-phases.md`.

### 4.0 Database and ground rules

- [x] Database blueprint approved (55 tables after step 8, T106): 54 tables in 8 areas, access model, build order (`docs/blueprints/database.md`, decision T96, 2026-11-17)
- [x] Database step 1: platform core
- [x] Database step 2: shop setup
- [x] Database step 3: catalog
- [x] Database step 4: members
- [x] Database step 5: orders, payments and push
- [x] Database step 6: stamp card
- [x] Database step 7: exports, billing, tracking and audit
- [x] Database step 8: push News (`push_campaigns`, `push_deliveries`; decision T106)
- [x] Database step 9: Billing chat photos (`billing_messages.photo_media_id` and `reference`, kind `photo`, optional plan payment reference; decision T107)
- [x] Database step 10: New order and Edit order columns on `orders` (`source`, `paid_amount`, `version`, `edited_at`) and the `changed` order message (decision T111; no new tables)
- [x] CI applies migrations to the dev project (D9)
- [x] Course skills (data, analysis, HCI, web, OOP, algorithms, platform, security, integration, prompts), UI approved / Done tracking, Start here doc (decision T102)

### 4.1 API base (before the first area)

- [x] Drizzle over `pg`, one transaction per request with `set local role app_api` and the shop setting (D1; T116, PR #48)
- [x] Guards in order: login, shop from `tenant_members`, `@Can()`; a test fails on any route without `@Public()` or `@Can()` (T116, PR #48)
- [x] Graceful shutdown, health check that also asks the database, 100 kB body limit (T116, PR #48)
- [x] Rate limits on public routes (`@nestjs/throttler`, approved in T104; T116, PR #48)
- [x] Timed jobs with `@nestjs/schedule` and advisory locks (D5; T116, PR #48)

### 4.2 Areas

Each area lists its screens; tick UI approved and Done separately.

- Login and sign-up (owner login, sign-up 3 steps, password codes, member join codes; Supabase leaves `packages/data`, T34)
  - [x] UI approved
  - [x] Owner side built on NestJS and tested against local Supabase in CI (launch phase 2; T116, PR #48). Member join codes come with phase 6
  - [ ] Done
- Shops and settings (Settings: Your shop, You, hours, ordering, delivery, payments, Plan and storage; Editor draft and Publish; uploads and Storage)
  - [x] UI approved
  - [x] Built on NestJS and tested against local Supabase in CI: Settings sections, uploads, Storage files, Editor draft, Publish and preview link (launch phase 3; T116, PR #48). Cleanups (phase 4), exports, file downloads and the account delete request (phase 6, T117, PR #49) followed; the plan comes with phase 7
  - [ ] Done
- Catalog (Menu or Products: items, variants and templates, add-ons, categories, photos, archive)
  - [x] UI approved
  - [x] Built on NestJS and tested against local Supabase: categories, items with choices and versions, add-ons, ready-made choices, sort, sold out today, bulk actions in one request, archived photo cleanup, storefront refresh after changes (launch phase 4; T117, PR #49). Start with samples and Clear samples with photo copies followed (T117, PR #49)
  - [ ] Done
- Storefront reads (shop home, menu, item sheet, shop info, closed and busy states)
  - [x] UI approved
  - [x] Built on NestJS and tested against local Supabase: storefront pages read on the server with cached pages refreshed by the API, quote, schedule, shop addresses (launch phases 4 and 5; T117, PR #49)
  - [ ] Done
- Orders and payments (checkout and Place order, receipt and status, proofs, order chat, owner Orders Board, List and Calendar, Change time, Recall, expiry job)
  - [x] UI approved
  - [x] Built on NestJS and tested against local Supabase: Place order in one transaction, receipts, payment photos, order chat, owner Orders, New order and Edit order, expiry job, order pushes and the owner's emails (launch phase 5; T117, PR #49)
  - [ ] Done
- Members and stamps (Join, Rewards, account and picture and saved places (R22), Members page, counter stamps with Undo, claims, limited prizes)
  - [x] UI approved
  - [x] Built on NestJS and tested against local Supabase: member login by emailed code, Join with the welcome stamp, stamps on completed orders, Rewards and claims, the owner's Members page, counter stamps with Undo, the stamp card, push News with its limits and send job, the counter note on a member (launch phase 6; T117, PR #49)
  - [ ] Done
- Reports (Home: today, Needs you, Sales card, best sellers, busy hours; exports)
  - [x] UI approved
  - [x] Built on NestJS and tested against local Supabase: Home, trends and the period picker from one 60-day read (a hand count for a food and a retail shop; 10,000 orders well under a second), exports as a ZIP with a 24-hour link (launch phase 6; T117, PR #49)
  - [ ] Done
- Platform (Super Admin, go-live approval, plan payments, Billing chat, help mode with audit, Meta Conversions API job, emails through Resend)
  - [x] UI approved
  - [x] Built on NestJS and tested against local Supabase: owner Plan with payment events at the owner's own time, Super Admin (approve with a 10-minute Undo, test shops, record, extra days, reminders, close, create a client shop), help mode with an audit row per write, the Meta sender with too-old, token and retry rules, plan reminders and pause, the daily summary email, Super Admin's authenticator second step (launch phases 7 and 8; T118)
  - [ ] Done

## Phase 5: Launch

From `A-mvp.md` sections 5 and 6 and `docs/launch.md`. The founder does the by-hand steps; `launch.md` has the clicks.

### 5.1 Set up live

- [x] One launch guide with every by-hand step in order, Parts A to H (`launch.md`, 2026-11-26)
- [x] Request logs on Railway (pino, no customer data) and the four launch tests: shop wall on every owner route, demo login, rate limits, payment photo checks (T136, 2026-12-01)
- [x] Staging test fixes from launch Part E: menu and category photos upload, no unpaid banner before go-live, sign-up console clean (T137, 2026-12-02)
- [x] Part E follow-ups: help-mode end on Activity, reward add-item hint, export name/range/email, members summary, desktop brand panel (T138, 2026-12-02)
- [x] Email only for logins, accounts and billing; order alerts by push; daily email counter with a warning at 80 (T139, 2026-12-02)
- [x] Billing ready for paying shops: plan pause told apart from the owner's pause, a waiting payment holds the pause, last-day notice, midnight page refresh, billing Test tools (T140, 2026-12-02)
- [x] Welcome stamp after notifications, with join, add-to-home-screen and notification steps and a Get the app page for every phone (T141, 2026-12-02)
- [x] iPhone test follow-ups: demo shops keep their logo and colour on staging, tagged and early-fetched shop icons, Editor icon note, prize shows the free item's photo, checkout phone prefill fix (T143, 2026-12-05)
- [x] Customer Log in page (email code) linked from every Join place, and Android pushes with shop icon, badge and News photo (T144, 2026-12-05)
- [x] Shop news required in the welcome step, News 1 a day and 5 a week, member phones follow every order, Account Turn off on this phone, push queue cleanup (T145, 2026-12-05)
- [x] News hours 7 AM to 10 PM on live, any hour and no limits on staging (T146, 2026-12-06)
- [x] Live payment photos and order updates (5 s while a payment moves, push wakes open pages), Payment received push, List Today carries open orders, quieter Notify me, plain QR in Share my shop (T147, 2026-12-06)
- [x] iPhone Safari notification switches: Shop news no longer says offline, it waits for Add to Home Screen like order updates, and Account › Notifications and the receipt's Notify me link to Get the app (T148, 2026-12-07)
- [x] Don't Allow fixes: no false Done toasts, a "Next, your phone asks" note before the phone's question, Settings steps for iPhone, Android and computers, switches update when you come back from Settings (T149, 2026-12-07)
- [x] Shop changes reach the installed app: a new look, menu, hours or prices show on the next open or when the customer comes back to the app (T150)
- [x] Remove sent News, News word check, Member QR on every build, scanned QR links in Members and Orders search (T151, 2026-12-07)
- [x] Members count badge from 3 members, Editor note while hidden (T152, 2026-12-07)
- [x] Owners get order alerts on their phone: Home Screen steps, Allow note, Don't Allow help, test alert, phone QR on computers, Home and checklist nudges (T153, 2026-12-07)
- [x] Receipt: full order copy for Messenger, print only the slip, saved image like the slip, Messenger and Call side by side (T154, 2026-12-07)
- [x] One button turns on order updates and shop news (welcome step and Account), no note before the phone asks, no Print on the customer receipt (T155, 2026-12-07)
- [x] Brand logos (Facebook, Messenger, Google, Maps, GCash, Maya), Super Admin GCash and Maya QR, accurate Settings previews, safe Messenger and Facebook links, QR crop and check, photo drop and paste (T156, 2026-12-07)
- [x] Staging end-to-end test fixes: Crop photo works on the live sites, the order panel stays Done, delivery slip says Code, slip money rows read like checkout, small words (T157, 2026-12-12)
- [x] Smoothness fixes: dashboard taps no longer wait on the login check (order panel tabs, close and swipe, filters), Members search keeps every letter, no signal keeps the owner signed in, menu category chips light the right one, receipt Notify me turns on shop news too, New order member list loads early, no refresh burst on return (T158, 2026-12-12)
- [x] Orders calendar easier to read: count tag, 3-step busy bar, still-open clock, key on top, icons on Orders, Booked and Sales, same signals on Day and Week (T159, 2026-12-12)
- [x] Production readiness fixes: basket price check, half-height panel bar on iPhone, APP_ENV and database certificate required, year-long photo caching, storefront in Singapore, pool 10, lighter storefront CSS (T160, 2026-12-12)
- [x] Install for everyone: top bar install icon for guests, guest Get the app, App link QR in Share my shop, App poster (T161, 2026-12-12)
- [x] One shared tab bar for every screen + guard test (T161b, 2026-12-12)
- [x] Billing and Super Admin fixes before Meta: late approval dates, reject refresh, reminder lines, rejected notice, Checking chip, Today once per payment, Starter plan catalog (T162, 2026-12-13)
- [x] Meta review fixes after the Part F live test: Complete registration after the shop is made, retry rate limits, test event with a test person, one external_id per person, phone on Submit application (T163, 2026-12-14)
- [x] README Launch MVP A list checked against the code and ticked, docs aligned with `main` (T164, 2026-12-14)
- [x] Terms of service and Privacy notice for shop owners, linked from sign-up; authenticator reload note (T165, 2026-12-14)
- [x] Editor preview shows examples in a new shop's empty parts (banners, announcement, products, stamp card), never published (T166, 2026-12-14)
- [x] Editor on tablets and computers: page buttons in the top bar, taller preview (T167, 2026-12-14)
- [x] Public Starter plan page at /plans, linked from the platform home and Settings › Plan (T168, 2026-12-14)
- [x] Landing page redesign at /plans (the root opens it): tour recordings in an iPhone frame, sample shops band, Samples button in the top bar, phone price bar; sample links open the demo site; Log in is form only, Sign up keeps the tour in an iPhone (T184, 2026-12-18)
- [x] Offline sale on the same steps (Items, Cart, Charge) with the change to give and the slip on the finish screen (T187, 2026-12-18)
- [x] No Chat tab on a walk-in paid in full, no pickup code once a walk-in is Done (T188, 2026-12-18)
- [x] Phone Orders calendar starts higher: Booked and How to read in the Week / Day / Month row, month stats under the day list (T189, 2026-12-18)
- [x] Orders calendar like the approved boards, Pick day and time sheet, offline note with X + Offline sign, offline slip tidy, offline menu photos (T190, 2026-12-18)
- [x] New order redesign: Items, Cart, then Charge or Schedule; tappable steps; back arrow one step back; change to give; finish screen with the slip (T185 + T186, 2026-12-18)
- [x] Dashboard redesign part 1: order type colours, letter circles, new order cards, Day timeline, bell fix, no "More below" (T191, 2026-12-23)
- [x] Dashboard redesign part 2: new menu and phone dock, Messages page, one Find, one top row (T192, 2026-12-23)
- [x] Dashboard redesign part 3: List by due day with the order beside it, payment photo and Approve on the order page, laptop Week by part of the day (T193, 2026-12-23)
- [x] Dashboard redesign part 4: Home by what needs you, Members list first with Insights, Menu rows with one switch and the item beside, Settings with one line per section (T194, 2026-12-23)
- [x] Dashboard redesign part 5: Downpayment on booked orders (Settings, checkout, receipt), Record payment sheet for all or a part (T195, 2026-12-23)
- [x] Phone Day view: the customer's name keeps its room beside a payment to check, the picked day scrolls into view (T196, 2026-12-23)
- [x] Closed side menu: icons in the middle of the highlight (T197, 2026-12-23)
- [x] One meaning per colour on Orders, Calendar, Home and Messages; red Orders number for new and late orders only (T198, 2026-12-23)
- [x] Bug hunt across every feature: code read, 37 fixes with tests, every page checked on phone and laptop (T199, 2026-12-23)
- [x] Stamp card in three steps, one item picker with search and photos, News by starter, Write news on one screen, category icons and Prize tag on Menu (T200, 2026-12-23)
- [x] Dashboard small fixes from the founder's PDF: late label, bigger New order button, Get the app page, Offline sign, Find before typing (T201, 2026-12-23)
- [x] Photos and storage: one photo library with pictures, search, picking many, photo details, Free up space and Save a copy (T202, 2026-12-23)
- [x] Plan page: days left, pay ahead, the three steps of a payment and our chat side by side (T203, 2026-12-23)
- [x] Settings Shop, Hours, Ordering, Delivery and Payments: rows that read at a glance, the usual answers in one tap, "Customers see" beside them (T204, 2026-12-23)
- [x] My photos: an item can use a photo the shop already has (T205, 2026-12-23)
- [x] Shop info with a cover photo and words in the shop's colour that always read (T206, 2026-12-23)
- [x] My App: short list of parts, Fonts and Cover photo of their own, Publish list with Undo, hours, contact, stamp card, categories and best sellers edited right there (T207 to T209, 2026-12-23)
- [x] Three dashboard looks (Creamy white, Smart App, Black) and System, one-step switch, scrollbars that hide (T211, 2026-12-23)
- [x] Checkout fills in a member's details and saved addresses on any phone, with Edit for one order; Sign out clears them from the phone (T215, 2026-12-26)
- [x] Owner adds members by hand with a starter PIN; members log in with a mobile number or member code and their own PIN (T216, 2026-12-26)
- [x] Customers change their own name, mobile, email, PIN and delivery addresses in Account › Edit details (T217, 2026-12-26)
- [x] The owner pastes or uploads a whole customer list, checks it, and sees who has not logged in yet (T218, 2026-12-26)
- [x] Short sign up: 3 steps, the rest on Home's Go live card; built but not launched, together with the landing page (T249, 2026-12-26)
- [x] New landing page in `apps/landing`, built but not launched: it goes live together with the short sign up (T214, 2026-12-25)
- [x] Search and link previews: menu in the HTML for crawlers, canonical shop addresses, sitemap and robots per address, structured data, share pictures, landing page at the root (T213, 2026-12-23)
- [x] New order keeps its price when Member is tapped and nobody is picked; the iPad menu's New order button has a name (T212, 2026-12-23)
- [x] Home: an announcement leaves on its Until day (T210, 2026-12-23)
- [x] Receipt and ticket fixes: faster Save image, cancelled and expired stamp, paid state line, shop logo on the picture, App QR with the shop icon, Save ticket picture, honest printer words (T170, 2026-12-15)
- [x] Speed and smoothness Batch A: no blur behind dialogs and sheets, chat fade in the item window, solid heart and photo chips, beams go around once, no banner zoom, faster tap and Add (T171, 2026-12-16)
- [x] Menu choices: optional Choose 1 clears on a second tap, tidy rows, required add-ons sold out = Sold out, sold-out add-on on an edited line, stock at the booked time (T172, 2026-12-16)
- [x] Checkout tap to fix: Place order takes the customer to what is missing, address on the How card, street address required from checkout, Landmark optional, half-typed email fixed (T173, 2026-12-17)
- [x] Offline New order planned: `docs/blueprints/offline-pos.md` and `native-apps.md` (plan only; founder answered all 20 decisions with A; online fixes T174 paused-plan New orders and T175 reload duplicate come first, then offline tasks T176 to T183) (2026-12-17)
- [x] Paused plan: no New orders (API `plan_paused`, a resend of an earlier order still answers, Edit order still works, demo shops exempt; New order shows Plan paused with Pay plan) (T174, 2026-12-17)
- [x] No double order after a reload: New order keeps its order and key on the phone, sends a cut-off order again with the same key, and a day-old sending copy waits for Check Orders and Clear (T175, 2026-12-17)
- [x] Offline engine foundation (no screen yet): offline sale schemas and flags, pricing from signed prices, outbox engine (save first, one sender, oldest first, 8 s deadline, backoff), IndexedDB stores, login copy, arming checks, engine lint wall; packages `idb`, `fake-indexeddb`, `fast-check` (T176, 2026-12-17)
- [x] Offline devices and database: migration `20261218100000_offline_sales` (shop switch for test and sample shops only, `offline_devices`, offline columns on `orders`), Devices routes (turn on, list, turn off, signed menu copy, heartbeat), Super Admin offline switch, pgTAP and API tests (T177, 2026-12-17)
- [x] Offline sale upload: `POST /owner/orders/offline` keeps every paid sale at the phone's signed price with notes (price changed or not recognised, item changed, sold past limit, member removed, plan paused, time adjusted, over cap, late, key reused), sale-day numbers, stamp period by sale time, Delete archives while offline is on (T178, 2026-12-17)
- [x] Dashboard opens with no signal on a phone selling offline: `/push-sw.js` keeps this build's page, scripts, styles and font only after the phone is turned on (every other phone unchanged), opens offline, keeps menu photos, new version waits for Refresh (T179, 2026-12-17)
- [x] Offline New order screens: Settings › Devices (turn this phone on, every phone, Turn off), New order with no internet (cash walk-ins from the menu copy, members by name or code, Saved · A-12, offline slip), "N not sent" chip and list (Send now, Try again, Save a copy), Log out held while sales wait, opens offline from the phone's login copy, order panel offline note and flags, Home row (T180, 2026-12-17)
- [x] Offline automated tests: invariant tests (fast on every push, full stack 300 runs nightly), the 10 scenario timelines against the real API, the 3 x 200 burst test with its pass bars, nightly workflow `offline-nightly.yml` (T181, 2026-12-17)
- [x] Offline watch and support: Super Admin › Offline phones, the shop's Sell without internet switch in Super Admin, server log counters; the shop guide is the "How selling without internet works" card in Settings › Devices (T182, 2026-12-17)
- [ ] Offline pilot (T183): staging pilot by hand on Android and iPhone (`docs/offline-pilot.md` Part A), then the live pilot when you decide (Part B); guide written 2026-12-17
- [ ] API refuses to start without `APP_ENV`, and staging and live always check the database certificate (code built in T160, 2026-12-12); left: Enforce SSL on live Supabase (`launch.md` G1)
- [ ] Live Supabase project on Pro with daily backups; dev becomes staging (D4)
- [ ] Live Supabase settings: custom SMTP through Resend, email confirmation on, code expiry 10 minutes, leaked-password protection on, Data API off, "automatically expose new tables" off
- [ ] Railway API on its domain, Singapore, health check set
- [ ] Vercel Pro, storefront and dashboard on their domains (`*.webserbisyo.com` per shop with `shop.webserbisyo.com/<slug>` as backup, `app.webserbisyo.com`; T105); old rsvp domains removed
- [x] Resend domain `mail.webserbisyo.com` verified (checked 2026-12-14); emails from `codes@mail.webserbisyo.com` (sign-up code, shop is live, reminders, payment answers; order alerts are push since T139)
- [ ] Live deploys wait for green checks: Railway Wait for CI and Vercel Deployment Checks (T118 Q15, in place of branch protection; `launch.md` Parts C3 and G4)
- [x] Live migrations only through the "Apply migrations to live" workflow with your approval (T118 Q14; code done, set up in `launch.md` Part G2)
- [x] Security headers on the dashboard and storefront, Super Admin second step (T118; code done)
- [ ] Jobs running: expire unpaid transfers, delete proof photos after 30 days, clear unconfirmed uploads, send outbox, drop old leads (D6)
- [ ] Restore from a backup tried once and written down (the monthly "Restore drill" workflow is built; its only run, 2026-12-01, skipped every step because there is no live database yet; run it once in `launch.md` Part G2)
- [x] Meta: Pixel and Conversions API tested in Test events on staging, all 8 events, with the Digital Hub portfolio (`launch.md` Part F, T163, 2026-12-14); live gets the same values in Part G3/G4
- [x] Super Admin set up on staging: platform admin flag, Setup values (`launch.md` Part D3); repeat on live in Part G6
- [ ] Terms and privacy notices checked by someone who knows RA 10173; breach plan written

### 5.2 Launch acceptance (on a real phone)

- [ ] 1. A customer orders in under a minute (pickup GCash, walk-in cash)
- [ ] 2. The owner sees the new order without refreshing and finishes it
- [ ] 3. A rejected proof can be sent again; an approved one marks the order paid
- [ ] 4. A member joins, earns stamps and redeems a reward
- [ ] 5. Shop A can never see shop B's data (tested)
- [ ] 6. The storefront installs on Android and iPhone, opens the saved copy, shows an offline page
- [ ] 7. Lighthouse mobile 90+ on home and menu; at most 300 KB JS per page; CLS under 0.1 (T14 Lighthouse table filled)
- [ ] 8. A privacy page per shop is linked from checkout, account and the footer; marketing opt-ins unticked
- [x] Outside tap closes every dialog, even one opened from another; no strip kept free for scrollbars; a fade above a sheet's Save; page tabs keep the open one in the middle (T219, 2026-12-27)
- [x] Shop app basket and checkout: tidy lines, the stamp line on top, Goes well with as photos, one tap on Walk-in or Pickup, order beside the steps on a laptop (T220, 2026-12-27)
- [x] Menu › Add-ons and Variants: one page design with number tiles, item photos, a preview to tap, ready-made sets and Undo; ready-made categories for a new shop (T221, 2026-12-27)
- [x] New order cart with bigger photos; Orders calendar: Show less, + on every part of a day, Schedule on the Day view, one loading shape (T222, 2026-12-27)
- [x] Start pages for a new shop: Home, Orders, Messages, Members, Insights, Items and New order show three steps beside an example; setup checklist with icons and Do this next (T223, 2026-12-27)
- [x] The API waits for its migration before it takes requests (T224, 2026-12-27)
- [x] Pro 1: Starter and Pro. Which plan a shop is on, Move to Pro with unused Starter days taken off, Go back to Starter, and the same in Super Admin for a pilot shop (T225, migration `20261228100000_plan_tier.sql`, 2026-12-27)
- [x] T226 Pro step 2: payments and the activity log. Every amount on an order is its own row (all shops), Team › Activity shows who did what (Pro), one migration (needs a yes)
- [x] T227 Pro step 3: staff logins. Up to 5 people with a face, a job and a 4-number PIN on a shared tablet or their own phone; a money limit for cashiers; Activity with a name on every line; one migration (needs a yes)
- [x] T228 Pro step 4: the Kitchen screen (Packing in a retail shop) with its own login. Only what to make, ticks, Start and Mark ready, what ran out, a sound for each new order; cashiers may say what ran out too; one migration (needs a yes)
- [x] T229 Settings "Customers see" previews draw the shop's own parts, so they always match the shop: Shop, Hours, Ordering, Delivery and Payments. A hidden address stays on the server, and pickup receipts show the pickup note (no migration)
- [x] T230 Pro step 5a: a yes for big money. Give money back for items of a finished order, a cashier's question over their limit, the answer on the owner's or a manager's phone or by PIN, Give it back later, all in Activity and on the receipt; one migration (needs a yes)
- [x] T231 Pro step 5b: discounts at the counter. Senior and PWD (20% off the card holder's own share, name and card number kept), pesos off with a reason and the same limit as money back, in New order and on an open order, on receipts, in Activity and in the owner's download; one migration (needs a yes)
- [x] T232 Pro step 6: the cash drawer. My drawer (count at the start by tapping bills, take cash out or put it in, count and close, take over), Team › Drawers for the owner and managers with how each one adds up, a row on Home when one was off, lines in Activity; one migration (needs a yes)
- [x] T233 Pro step 7: the Sales page. Overview, Items, Team and Money for any days of the last year, what each item costs and what is left, a goal for the week, who sold what, an Excel file for the bookkeeper, and Your team today and the goal on Home; one migration (needs a yes)
- [x] T234 Pro step 8: the shop's own receipt and the Bluetooth printer. Settings › Receipt (logo, address, who served, stamp card, QR, last line, with the paper beside it), a receipt that prints by itself after a sale, order tickets straight to the printer, and a receipt picture for an iPhone; one migration (needs a yes). Still to do: one real 58 mm and one real 80 mm printer
- [x] T235 Pro step 9: stock counts. Menu › Stock (how many are left, how long they last, what to buy), sold out by itself at zero, "Only 3 left" for customers, the count at the counter, the kitchen and the order window; one migration, two tables (needs a yes)
- [x] T236 Offline sales checked against every Pro part (staff logins, kitchen, asks, discounts, drawer, sales, receipt, stock, going back to Starter); a late sale goes in the drawer it was sold in, and closing a drawer warns about sales not sent yet; no migration
- [x] T237 Back online after a lost connection (founder's iPhone test): broken pages open by themselves, Home's chart is kept on the phone, waiting sales send at once, Devices says Ready, a sale over the limit is refused before Save
- [x] T238 The 6 sample shops on live: the copy is built and tested on two local databases; the founder ran it on 2026-12-30 (all 12 pages open)

### 5.3 First paying shop

- [x] T239 Fresh sample data: one GitHub button gives the 6 sample shops a new day (about 160 orders each), for filming
- [x] T240 Points (Pro): a shop gives stamps or points; up to 6 prizes; customers earn on every peso and pick a prize at checkout; change over and back with nothing lost
- [x] T241 Vouchers (Pro): ₱ off, percent off, a free item or free delivery with a code; the owner makes and shares one; customers use it at checkout, staff at New order
- [x] T242 A team link opens again until its person logged in: 24 hours for someone's own phone, 15 minutes for a tablet; asks to leave Messenger's browser first
- [x] T243 One window to hand over a new login (member or team): read the message, send it, or let them scan; device list fits the phone
- [x] T244 A team login link can go to someone's email: an optional box under the message, only the link, the PIN stays in person
- [x] T245 Recently deleted: add-ons and variants wait 30 days and go back whole with one tap
- [x] T246 A cashier's question rings on a manager's own phone, with a test, and a way to log in to the app on an iPhone's Home Screen
- [x] T247 End-of-day slip: a closed drawer and its day's sales on one paper, printed or saved as a picture
- [x] T248 Discounts on sales made with no internet: senior, PWD and pesos off, on the slip and on the order once it is sent
- [x] T250 Catering sample shop Salu-Salo on staging, then copied to live with the other sample shops
- [x] T251 Shop Home and Menu polish: tags, logo background, category circles, wide desktop Menu with search in the top bar, new loading screens
- [x] T256 Receipt on every plan, the customer's slip is the real receipt, laptop checkout with Place order on the right, QR after ordering
- [x] T252 Menu QR logo: app icon in the middle of the Shop link QR and order poster, Logo in the middle switch (this device)
- [x] T253 Super Admin redesign: Messages inbox, docked shop panel, tables with years, emails to the founder
- [x] T254 Set up with AI in the owner dashboard, for Super Admin in help mode only (needs `GEMINI_API_KEY` by hand)
- [x] T255 One Log in page: Owner and Team tabs, short team code instead of pasting links, install steps in sign-up and on the team link
- [x] T258 Welcome stamp lands on the first Allow on iPhone (one question a tap)
- [x] T259 New stamp flow: one next button after Join, the stamp comes down on the card, Rewards says progress once
- [x] T260 Rewards in the shop's own colour in shop apps (mint stays in the dashboard)
- [x] T261 Free trial days follow Super Admin › Setup on every page
- [x] T262 Landing page open to Google; one front door; the dashboard's private pages kept out of search
- [x] T263 Owners set and change their shop link; old links and printed QR codes keep working
- [ ] A pilot shop set up, approved and taking real orders on the live database
- [ ] First plan payment approved (Starter ₱399, T92, T136)
