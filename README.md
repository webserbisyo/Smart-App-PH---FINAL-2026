# Smart App PH

> Your shop's own ordering app, with a stamp card that brings customers back. Built for small Philippine food and retail shops.

Smart App PH gives each small shop (café, burger stand, bakeshop, water refilling station, clothing seller) two things:

1. **A storefront app** that customers open from a link or QR code and can install on their phone. They order as walk-in, pickup or delivery, pay in cash, cash on delivery, or GCash/Maya/bank with an uploaded proof, and join as members to collect stamps.
2. **An owner dashboard** for orders, the menu or product list, members and stamps, the storefront editor, insights and shop settings.

Flat monthly fee (Starter ₱399 a month, 14 days free), no commission per order, and the shop owns its customer list. "May app ka na, may website ka pa."

**Status (2026-12-14):** every Launch MVP A feature below is built and runs on staging, except the two still unticked (NestJS API on Railway, dev database); preview and demo builds use sample data. Launch guide Parts A to F are done (Part F, Meta, on staging). Part G, going live, is in progress on the free plans; Supabase Pro and Vercel Pro come before the first paying shop. Task status: [`docs/PROGRESS.md`](docs/PROGRESS.md); by-hand steps: [`docs/launch.md`](docs/launch.md).

---

## Features

How to read this list:

- `[x]` means the feature works end to end on the dev database (not only on mock data). `[ ]` means not yet.
- **A** = Launch MVP A (the first paying shops). **B** = Launch MVP B (after launch, built one module at a time behind a per-shop switch). Scope: [`docs/blueprints/A-mvp.md`](docs/blueprints/A-mvp.md) and [`docs/blueprints/B-full.md`](docs/blueprints/B-full.md); every page and its decisions: [`docs/blueprints/features.md`](docs/blueprints/features.md).
- Tick a box in the same PR that makes the feature work on the dev database. Task progress stays in `docs/PROGRESS.md`; this list is per feature.
- To add a feature: add one line in the right group with its letter, and its row in [`docs/blueprints/features.md`](docs/blueprints/features.md).

### Launch MVP A

Checked against the code on `main` @ 900b366 on 2026-12-14 (T164). Lines marked "(T…)" changed after this list was first written; the decision says why.

#### Storefront (customer app)

- [x] **A** Shop home: logo, name, open or closed now, banners (up to 3), announcement, reward card or "Join and get 1 free stamp", categories, best sellers, About, hours and contact
- [x] **A** Phone app shell: top bar with the order-type and area pill, floating 4-tab dock (Home, Menu or Products, Rewards, Orders), basket bar above the dock
- [x] **A** Desktop layout: top navigation, two columns, sticky basket column from 1280 px
- [x] **A** Menu or Products page with search, sticky category chips, sold-out items greyed out, shareable item links
- [x] **A** Item sheet: photos, variants (up to 2 choices such as Size and Colour), add-on groups with required or optional rules and min/max picks, quantity, note
- [x] **A** "Goes well with" side dishes and extras suggested on the item and in the basket
- [x] **A** Favourites: heart an item, saved on this phone, a Favourites chip on the menu
- [x] **A** Basket saved on the phone per shop; changed or sold-out lines flagged and left out of the total
- [x] **A** Closed or paused shop: the basket stays, and checkout offers the next opening times as a scheduled pickup or delivery (owner switch)
- [x] **A** Offline: the basket and checkout details stay; Place order waits until the phone is back online and re-checks prices
- [x] **A** One-page checkout: how (walk-in, pickup now or at a time, delivery), who (name, mobile, remembered), pay; prices re-checked before placing
- [x] **A** Delivery area: pick a zone with its fee, "Use my location" suggests the nearest zone, address with landmark and an optional map pin
- [x] **A** Receipt page: big order number, QR, live status, payment proof upload, "Track your delivery", Messenger hand-off, save or share the link
- [x] **A** Save the receipt as an image like the paper slip (no customer Print, T155)
- [x] **A** Order thread on the receipt (payment proof first, then system updates)
- [x] **A** My orders and "Order again"
- [x] **A** Private rating after a completed order, plus the shop's Google review link
- [x] **A** One "Notify me" button turns on order updates and shop news by web push (iPhone only after Add to Home Screen; T155)
- [x] **A** Installable app (PWA): per-shop icon and name, opens the saved copy instantly, offline page, install card after joining or a first order, install icon in the top bar and a Get the app page (T141, T161)
- [x] **A** Privacy page per shop, consent line at checkout, separate unticked marketing opt-ins
- [x] **A** Shop brand colours: one brand colour and a logo generate a 60/30/10 palette with a contrast check; status colours never change
- [x] **A** Customer Log in with an email code from Join, Account, Rewards and Orders (T144)

#### Members and stamps (the selling point)

- [x] **A** Guest checkout by default; join with a 6-digit email code (no passwords for customers)
- [x] **A** 1 welcome stamp on joining once notifications are on (owner switch; T141, T155)
- [x] **A** Stamps for completed and paid orders over the owner's minimum; taken back if the order is reversed
- [x] **A** Three reward types: peso discount, free item (from the shop's own products), custom prize (claim code and QR, the owner marks it given)
- [x] **A** Rewards tab with the stamp card, progress and the reward-ready moment
- [x] **A** Member QR on the account page; the owner scans it with the phone camera to open that member in the dashboard
- [x] **A** Past guest orders link to the member by order link or the same email, never by phone alone
- [x] **A** Shop News: push a short news with a photo and link to members or a group, at most 1 a day and 5 a week, 7 AM to 10 PM (T106, T145, T146)

#### Owner dashboard

- [x] **A** Owner sign-up, login, password reset by code; a Go live card with Ask to go live, then the founder approves (T89)
- [x] **A** Home: setup checklist, items that need you (to verify, waiting, prizes to give, order alerts off), today's numbers (no stock counts in A, N26)
- [x] **A** Orders board: live new orders with a chime and tab count, one next-step button per order, scheduled orders shown apart, order age warnings
- [x] **A** Orders calendar for scheduled orders: count, busy bar, still-open clock (T85, T159)
- [x] **A** Order detail: proof zoom, reference copy, approve or reject with a reason, record cash, cancel with a reason, tracking link, rider details, print slip
- [x] **A** Badges on orders: First order, Member, Reward used
- [x] **A** Menu or Products: categories, items, photos, variants, available or sold out, add-on groups (shared library), "Goes well with" picks, archive instead of delete
- [x] **A** Members: every customer with filters (new this month, regulars, reward ready, almost there, quiet for 30 days), member detail with stamp history and notes (no tags in A, M14)
- [x] **A** Stamp card settings: on or off, minimum order, stamps needed, welcome stamp, reward type and details, live preview, impact warning before changes
- [x] **A** Give or remove stamps by hand with a required reason and a daily cap; every change is in the stamp history and the audit log
- [x] **A** Prize claims list: give or cancel pending custom prizes
- [x] **A** Editor: edit the real storefront on the page (logo, colours, banners, announcement, featured items, About, contact, sections on or off) with Draft and Publish
- [x] **A** Logo colour helper: reads the logo's main colours and suggests 60/30/10 palettes that pass the contrast check
- [x] **A** Insights: sales, orders, average order, order types, payments, best sellers, busy hours, new members, repeat customers, stamps given and redeemed, ratings (shown in Home's trends, T69)
- [x] **A** Settings: shop info, hours and closed days, pause orders, order types, closed-shop scheduling, delivery zones, payment accounts with QR, account
- [x] **A** New-order and payment-photo alerts by push on the owner's phone and laptop, with install steps and a test alert (T139, T153); order emails come with Pro
- [x] **A** Share my shop: link, shop QR, app QR and printable posters (T147, T161)
- [x] **A** Save a copy: a month of orders, payments and photos as a ZIP (T66, T138)
- [x] **A** Plan: Starter ₱399 a month, 14-day trial from approval, pay by GCash or Maya with a receipt photo, reminders, grace and pause (T136, T140, T162)

#### Platform, security and quality

- [x] **A** Multi-shop from day one: every table carries the shop, row-level security on every table, the same check in the API (launch guard tests, T136)
- [x] **A** Totals, stock and stamps computed on the server, never trusted from the phone
- [x] **A** Gap-free daily order numbers; a double tap never makes two orders
- [x] **A** A screenshot never marks an order paid; a reference number works once per shop
- [x] **A** Unpaid GCash, Maya and bank orders expire (30 minutes by default); cash and COD wait for the owner
- [x] **A** Payment proofs private, deleted after 30 days
- [x] **A** Abuse limits on unpaid orders per phone and orders per shop
- [x] **A** Super Admin: approve shops, plan payments, Today, help mode with a reason, Setup, Tracking (T88, T118)
- [x] **A** Meta Pixel and Conversions API for our own sign-up ads, tested on staging (T118, T163)
- [ ] **A** Separate live database with backups before the first paying shop (`docs/launch.md` Part G)
- [ ] **A** Lighthouse mobile 90+ on shop home and menu, first-load JavaScript within budget (acceptance 7, not measured yet)

### Launch MVP B (after launch)

Each module ships switched off per shop and turns on when ready, so live shops never break. Scope: [`docs/blueprints/B-full.md`](docs/blueprints/B-full.md). **Pro** = in the ₱999 plan, **Business** = kept for the ₱2,999 plan, no word = not decided yet (T225).

#### Plans

- [x] **B · Pro** Starter and Pro: one page that shows both, Move to Pro (unused Starter days taken off), Go back to Starter, and the same for a pilot shop in Super Admin (T225)

#### Selling at the counter and in the back

- [ ] **B · Pro** POS: counter sell screen, cash with change, senior and PWD discount, order slip printing
- [ ] **B · Pro** Cash shifts: open, cash in and out, blind count at close
- [ ] **B · Pro** Voids and approvals with an owner PIN
- [ ] **B · Pro** Kitchen or Packing board (prep screen)
- [ ] **B · Business** Dine-in with table QR codes
- [ ] **B · Pro** Receipt with the shop's own look, and Bluetooth receipt printers
- [ ] **B · Business** The shop's own app in the stores (Capacitor)

#### Stock and catalog

- [ ] **B · Pro** Stock per product: movements with reasons, restock, low-stock list, stock value
- [ ] **B · Business** Stock per ingredient (recipes)
- [ ] **B · Business** Add-ons and combo choices linked to real products and their stock
- [ ] **B · Pro** Barcode scan for retail items

#### Team

- [x] **B · Pro** Staff logins: up to 5 people with a face, a job (manager or cashier) and their own 4-number PIN, on a shared tablet or their own phone; a money limit for cashiers (T227)
- [x] **B · Pro** Kitchen or Packer login, with a screen that shows only what to make: ticks, late ones in red, a sound for each new order, and what ran out (T228)
- [x] **B · Pro** Activity: who did what in the shop, and the money that went out today (T226)
- [ ] **B · Pro** Account security screen

#### Customers and marketing

- [ ] **B · Pro** Promotions and vouchers (percent, peso, free item, free delivery, members only)
- [x] **B · Pro** Points instead of the stamp card, earned per peso and paid with at checkout (T240)
- [ ] **B** Stamp card extras: several reward tiers, stamps per peso spent, stamp expiry, double-stamp days
- [ ] **B** Basket and favourites saved to the member account across devices
- [ ] **B** Google sign-in for owners and customers (T01b, moved from A by T164)
- [ ] **B** Customers extended: block, export, anonymize on request

#### Ordering

- [x] **A** Downpayment on orders booked ahead: off, a percent or a fixed amount, set in Settings (T195)
- [ ] **B** Recurring advance orders and occasion reminders
- [ ] **B** Shipping by region for online sellers
- [ ] **B** Delivery booking by API (Lalamove), map picker and road distance

#### Insights and platform

- [ ] **B · Pro** Full reports: breakdowns, comparisons, cohorts, Google Sheets
- [ ] **B** AI insights and an AI brand assistant (tagline, palette names, banner text)
- [ ] **B** Online payments (PayMongo)
- [ ] **B · Business** Custom domains per shop

---

## Tech stack

| Part            | Choice                                                                                                   |
| --------------- | -------------------------------------------------------------------------------------------------------- |
| Monorepo        | pnpm + Turborepo, Node 24, TypeScript strict, ESLint + Prettier                                          |
| Storefront      | Next.js (App Router, Turbopack, `proxy.ts`, Cache Components), installable PWA with Serwist, on Vercel   |
| Dashboard       | Vite + React, TanStack Router and Query, React Hook Form + Zod, on Vercel                                |
| API             | NestJS on Express, written by hand (no Nest CLI), Zod validation, Drizzle + pg, pino logs; on Railway    |
| Data            | Supabase Postgres (84 tables, row-level security as a backup), Auth (email codes), Storage; only the API |
| UI              | shadcn on Base UI, ReUI, DiceUI, Magic UI; Tailwind CSS v4 tokens; lucide icons; Plus Jakarta Sans       |
| Email and push  | Resend for codes, accounts and billing; web push for orders and shop news                                |
| Shared packages | `@smartapp/core` (schemas, rules, words), `@smartapp/ui` (tokens, components), `@smartapp/data` (data)   |

Exact versions live in each `package.json`. Why each choice: [`docs/archive/RESEARCH.md`](docs/archive/RESEARCH.md) section 1.

## Demo shops

Five demo shops are used for mock data, screenshots and the seed: Kanto Smash Burgers (food, Marikina), AquaLinis Water Refilling Station (retail, Las Piñas), Tala Apparel (retail, Cebu City), Kapé Juan Coffee (food, Quezon City) and Panaderya ni Lola Remy (food, Malolos). Details and owner logins: [`docs/demo-shops.md`](docs/demo-shops.md). The demo password comes from the `DEMO_PASSWORD` env variable and is never in the repo.

## Run it

```
pnpm install
pnpm dev        # storefront http://localhost:3000, landing http://localhost:3001, dashboard http://localhost:5173, api http://localhost:4000
# On a phone on the same Wi-Fi, use the Mac's address instead of localhost (System Settings > Wi-Fi > Details), e.g. http://192.168.1.5:3000/kanto-smash
pnpm check      # typecheck, lint, test
```

Env files: copy each `apps/*/.env.example` to `.env.local` and fill in the values. Never commit them.

## Docs

| Doc                                                                              | What it is                                                             |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| [`AGENTS.md`](AGENTS.md)                                                         | Rules for AI agents (Antigravity, Claude); read on every task          |
| [`docs/README.md`](docs/README.md)                                               | The docs map: which doc answers which question, and what is archived   |
| [`docs/blueprints/`](docs/blueprints/)                                           | Foundation, A-mvp, B-full, features, database and launch-phase plans   |
| [`docs/ux.md`](docs/ux.md), [`docs/design-tokens.md`](docs/design-tokens.md)     | UX rules and design tokens                                             |
| [`docs/api.md`](docs/api.md)                                                     | API contract for the mock and NestJS adapters                          |
| [`docs/components.md`](docs/components.md)                                       | Installed components registry and the `/kit` page                      |
| [`docs/decisions.md`](docs/decisions.md)                                         | Approved decisions                                                     |
| [`docs/previews.md`](docs/previews.md)                                           | Public demo links on Vercel (sample data), step by step                |
| [`docs/launch.md`](docs/launch.md)                                               | Every by-hand launch step, Parts A to H                                |
| [`docs/archive/`](docs/archive/)                                                 | The long system paper, old blueprint and research (history, not rules) |
| [`docs/PROGRESS.md`](docs/PROGRESS.md), [`docs/CHANGELOG.md`](docs/CHANGELOG.md) | Task progress and merged changes                                       |

Agents read only the docs a task prompt names. The archived long docs are history: read them for background, never build from them.
