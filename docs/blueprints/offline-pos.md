# Blueprint: offline New order (dashboard POS)

Status: **plan only, nothing built.** Written 2026-12-17 from `main` @ 5d8fa66 (T173). Build tasks start at T174 (two online fixes, T174 and T175, then the offline work, T176 to T183). The founder answered all 20 decisions in section 10 with the recommended option A on 2026-12-17; they are recorded in `docs/decisions.md` (T174, T175, T176–T183).

Companion: [`native-apps.md`](native-apps.md) (Capacitor, Expo, desktop, and the day-1 rules this plan must follow so a native app needs no rewrite).

Words used here:

- **Sale**: one New order made at the counter (walk-in).
- **Outbox**: the list of sales saved on the phone that the server has not confirmed yet.
- **Offline pack**: the copy of the menu, prices, stamp card and payment choices that a phone keeps so it can sell with no internet.
- **Armed device**: a phone or computer the owner has turned on for offline sales (section 6.8).
- **Flag**: a note the server puts on an order that it accepted but wants the owner to look at ("price changed", "sold past the limit"). A flag never refuses a sale that was already paid.

---

## 1. Summary

**Goal.** The owner's New order screen keeps selling through an internet outage, and every sale reaches the server exactly once, with its stamp given once.

**v1 scope (recommended, section 10).** Dashboard PWA only, walk-in only, paid in cash and handed over at the counter. A member can be attached by scanning their QR; the stamp is given when the sale reaches the server. No prizes, no edits, no cancels, no payment collection, no pickup or delivery offline.

**Principle: append-only offline.** Offline, a phone may only add new sales. It never edits, cancels, collects or deletes. The server stays the source of truth: it takes each sale once (by its `clientKey`), keeps the price the customer paid, flags anything that changed while the phone was away, and runs each side effect (order number, daily counts, stamp, push) once, inside the same database transaction as the order.

**What we have today that helps.**

1. The owner order endpoint is already idempotent per shop: an advisory lock on `order:<shop>:<clientKey>` plus `unique (tenant_id, client_key)` on `orders` (section 2). WebNegosyo had to build this; we have it.
2. Every side effect of an owner order (number, daily counts, lines, stamp, push outbox) happens in one transaction. WebNegosyo's worst offline bugs came from side effects the phone ran one by one after the order ("29 register orders never deducted"). We cannot have that class of bug if we keep this shape.
3. The quote rules are pure functions in `packages/core` (`quote()`, `earnsStamp()`, `periodStart()`), so the phone can price a sale offline with the same code the server uses.

**What blocks offline today.**

1. The New order button is disabled offline and needs a live server quote (`screen.tsx:291`).
2. The `clientKey` lives only in React state (`screen.tsx:241`), so a reload between "tap" and "server answered" makes a second key and can make a second order. This happens online today; T175 fixes it first.
3. The dashboard cannot open with no internet: its service worker caches nothing (`vite.config.ts:65`, `globPatterns: []`) and the login copy lives only in memory (`shell-session.ts`, `router.tsx:300`).
4. `deviceStorage` (localStorage) silently deletes entries it can't read and silently falls back to memory on quota errors (`packages/data/src/device-storage.ts:48-62`). It must never hold sales.
5. The server would wrongly refuse some valid offline sales: sold out, daily limit, a price that changed, an item deleted while the phone was offline (section 2.3).

**The plan in one paragraph.** An armed device saves every walk-in sale to an IndexedDB outbox first (one record per sale, written and committed before the screen says "Saved"), then sends it at once with a deadline. If the send fails, the sale waits in the outbox and a single sender (one tab, chosen with Web Locks) retries oldest first with backoff. The server gets a new endpoint `POST /owner/orders/offline` that takes one sale per call, checks the device and the signed prices from the offline pack, keeps the customer's price, dates the order by the sale time, and flags instead of refusing. The dashboard's existing service worker learns to precache the app shell so it opens offline, without breaking order alerts or the new-version reload. Everything sits behind a per-shop flag that is off by default.

**Effort.** Two small online fixes first (T174, T175, before launch), then eight offline tasks, T176 to T183 (section 9), about 3 to 4 weeks of cloud sessions, one migration (founder yes needed), three new packages (founder yes needed: `idb`, `fake-indexeddb`, `fast-check`).

---

## 2. Today's New order flow (verified in code)

### 2.1 Sequence (online, today)

```mermaid
sequenceDiagram
  autonumber
  participant O as Owner (New order screen)
  participant D as packages/data (TanStack Query + fetchApi)
  participant A as NestJS OwnerOrdersController
  participant S as OwnerOrdersService
  participant P as Postgres (one request transaction)

  O->>O: clientKey = crypto.randomUUID() kept in React state (screen.tsx:241)
  O->>D: useOwnerQuote(slug, payload) on every basket change (screen.tsx:250)
  D->>A: POST /owner/orders/quote
  A->>S: ownerQuote(shop, body) uses quote({now: new Date()}) (service:859-868)
  S-->>O: Quote (prices from today's menu)
  O->>O: blocked = !online || !quote || problems ... (screen.tsx:291-300)
  O->>D: create.mutateAsync({payload, pay, handedOver, clientKey}) (screen.tsx:391)
  D->>A: POST /owner/orders (x-smartapp: 1, cookies, no timeout)
  A->>A: OriginGuard, SessionService, @Can('orders:manage'), ScopeInterceptor opens tx
  A->>S: createOwnerOrder(input) (service:511)
  S->>P: pg_advisory_xact_lock('order:'+shop+':'+clientKey) (service:515)
  S->>P: select order by (tenant, client_key), if found return it (service:525)
  S->>S: shops.read(), ownerQuote(shop, body), failOnQuote(q) (service:542-543)
  S->>P: take_prize() if a reward is used (service:549)
  S->>P: now = new Date(), next_order_no(manilaDate(now)) (service:566-568)
  S->>P: takeDailyCounts(lines, day, override) (service:570)
  S->>P: insert orders (source owner, seenAt = placedAt), writeLines (service:613)
  S->>P: stamp ledger use, order_events, linkMemberPhones (service:628)
  S->>P: if handedOver: completeAtCounter -> earnStamp -> push_outbox (service:631)
  P-->>A: commit
  A-->>O: { id, token, orderNo }
  O->>O: toast with Copy link receiptLink(slug, token), go to /orders?order=id (screen.tsx:408)
```

### 2.2 Every place that assumes "now"

| #   | Where                                                                                                                            | What it does with "now"                       | Effect on a late (offline) sale                                                                                         |
| --- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| N1  | `owner-orders.service.ts:868` `ownerQuote` → `quote({ now: new Date() })`                                                        | Prices and stock judged at the server's clock | Re-prices with today's menu; sold-out judged today                                                                      |
| N2  | `packages/core` `rules/quote.ts` `availabilityAt(scheduledAt, now)`, `openState(sf, now)`                                        | Stock windows and open state                  | Owner quote drops open/paused/busy (N8), but sold-out stays                                                             |
| N3  | `owner-orders.service.ts:566` `const now = new Date()` → `placedAt`                                                              | The order's time                              | A sale from 9 PM synced at 8 AM shows as 8 AM                                                                           |
| N4  | `order-book.ts:110` `nextOrderNo(now)` → `manilaDate(now)`                                                                       | Business date and order number                | A sale from yesterday gets today's date and number                                                                      |
| N5  | `owner-orders.service.ts:570` `takeDailyCounts(lines, manilaDate(due.dueAt))`                                                    | Daily limit day                               | Counts against the sync day, may hit `daily_limit_reached`                                                              |
| N6  | `order-steps.service.ts:322` `completeAtCounter(orderId, placedAt)`                                                              | Completed time                                | Follows N3                                                                                                              |
| N7  | `stamp-ledger.ts:102` `periodStart(card.rule.period, now)` and `earnForOrder(..., new Date())` from `order-steps.service.ts:347` | Stamp period cap ("1 stamp per day")          | Counts against the sync day; a sale from yesterday can lose its stamp because today's cap is used, or take today's slot |
| N8  | `owner-orders.service.ts:896-898` keeps only `empty_basket` and `reward_unavailable` from the base problems                      | Shop hours, pause and busy                    | Already ignored for owner orders (good)                                                                                 |
| N9  | `api-client.ts` `newRequestKey()` and `request_keys` pruned after 1 day (`platform/plan-jobs.ts:220`)                            | Idempotency-Key replay window                 | Not used by New order; would expire for a long outage                                                                   |
| N10 | `packages/data` `hooks/owner-orders/queries.ts` `LIVE_MS` 15 s, `PAYMENT_LIVE_MS` 5 s (T147)                                     | Polling                                       | Fine; pauses in background                                                                                              |
| N11 | `apps/dashboard/src/app/new-version.ts:34` reloads only when `navigator.onLine`                                                  | New build reload                              | Offline the page stays on the old build (good)                                                                          |
| N12 | Session cookies: access cookie refreshed on the way in, refresh cookie 30 days (`session-cookies.ts`)                            | Login lifetime                                | A device offline over 30 days must log in again before syncing                                                          |

### 2.3 Every server check that would wrongly refuse an offline sale

Correction to the starting hints: `failOnQuote` does **not** refuse a closed, paused or busy shop for owner orders, because `ownerQuote` drops those problems first (N8). The real refusals are:

| #   | Check (file:line)                                                                                                                                              | Code returned         | Why it is wrong for an offline sale                                                        | Plan                                                                                                                          |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| R1  | `order-book.ts:43-59` `failOnQuote`: line `sold_out` / `sold_out_today`                                                                                        | `out_of_stock`        | The item was available on the phone when sold; the cash is taken                           | Accept, flag `sold_past_limit`                                                                                                |
| R2  | `failOnQuote`: `item_missing`                                                                                                                                  | `item_unavailable`    | The item was hidden or archived after the phone's pack                                     | Accept with the pack's name and price, flag `item_changed`                                                                    |
| R3  | `failOnQuote`: option or variant missing                                                                                                                       | `invalid_options`     | Same as R2 for a size or add-on                                                            | Accept, flag `item_changed` (variant and option FKs are already `on delete set null`, T117 Q11)                               |
| R4  | `order-book.ts:124-140` `takeDailyCounts` without override                                                                                                     | `daily_limit_reached` | Same as R1                                                                                 | Call with `allowOver = true`, flag `sold_past_limit`                                                                          |
| R5  | `ownerQuote` re-prices with today's menu                                                                                                                       | none (wrong total)    | The customer paid the old price                                                            | Keep the device's signed prices (section 10.1), flag `price_changed`                                                          |
| R6  | `orders` migration line 110 `order_lines.item_id uuid not null` + FK `on delete restrict`; `catalog.service.ts:163` allows hard delete of a never-ordered item | FK error → 500        | An item created and deleted while the phone was offline, or deleted before its first order | Never hard-delete an item that is in a live offline pack: Delete archives instead while the shop has offline on (decision 13) |
| R7  | `failOnQuote`: `payment_unavailable`                                                                                                                           | `payment_unavailable` | The owner turned a payment method off while the phone sold with it                         | v1 sells cash only, which can't be turned off; flag if it ever happens                                                        |
| R8  | Reward: `ledger.lock` + `take_prize()` (`service:549`)                                                                                                         | `reward_unavailable`  | A prize could be spent twice by two offline phones                                         | Not allowed offline in v1 (decision 2)                                                                                        |
| R9  | `createOwnerOrder` `handedOver && type !== 'walk_in'` → 422 (`service:534`)                                                                                    | `invalid_input`       | Fine: v1 is walk-in only                                                                   | Keep                                                                                                                          |
| R10 | `CreateOwnerOrderInputSchema` `.strict()`                                                                                                                      | `invalid_input`       | An older app build sends fields the new server doesn't know, or the reverse                | Versioned offline schema with a `v` field; the server accepts the last two versions (section 6.4)                             |
| R11 | Session refresh fails after 30 days (N12)                                                                                                                      | 401                   | Sales stay on the phone                                                                    | Phone keeps them; asks the owner to log in; never deletes (section 6.6)                                                       |
| R12 | Help mode (Super Admin acting as owner)                                                                                                                        | allowed today         | An admin could arm a shop's device                                                         | Refuse arming and offline uploads in help mode (decision 17)                                                                  |

### 2.4 Every side effect and whether it is safe late

| Side effect                                    | Where                                                                 | Inside the order transaction?  | Safe late?                                                                                                          | Plan                                                    |
| ---------------------------------------------- | --------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Order number                                   | `next_order_no(businessDate)` (`orders` migration line 287)           | Yes                            | Yes, if the business date comes from the sale time; the number is the next free one for that day (gap-free per day) | Use sale-time business date (decision 6)                |
| Daily item count                               | `take_daily_count`                                                    | Yes                            | Yes with `allowOver`                                                                                                | Flag when over                                          |
| Order lines (name, price at sale)              | `writeLines` (`service:613`)                                          | Yes                            | Yes                                                                                                                 | Write the device's prices                               |
| Order events (placed, completed)               | `orderEvents`, `completeAtCounter`                                    | Yes                            | Yes                                                                                                                 | Use sale time for `placed` and `completed`              |
| Stamp earned                                   | `earnStamp` → `stamp_entries` unique `(order_id) where kind='earned'` | Yes                            | Yes, once per order by the unique index                                                                             | Count the period by sale time (decision 7)              |
| Member phone link                              | `linkMemberPhones`                                                    | Yes                            | Yes                                                                                                                 | Keep                                                    |
| Push to member (`stamp_added`, `reward_ready`) | `push_outbox` with unique `dedupe_key`                                | Row in transaction, sent after | Mostly: a "you got a stamp" for yesterday's coffee is fine within a day, odd after                                  | Send if the sale is under 24 h old, else stamp silently |
| Owner "new order" push                         | not sent for owner orders                                             | n/a                            | n/a                                                                                                                 | Keep (owner made it)                                    |
| `seenAt = placedAt`                            | `service:606`                                                         | Yes                            | Yes                                                                                                                 | Set `seenAt` to sync time so it does not ring           |
| Meta events                                    | none for owner orders (`track_events` customer side only)             | n/a                            | n/a                                                                                                                 | Keep none                                               |
| Receipt link token                             | `newTicket`                                                           | Yes                            | Yes                                                                                                                 | Shown after sync only                                   |

### 2.5 Plan, pause, help mode and demo

| State                     | Today for owner New order                                                                    | Finding                                                                               | Plan                                                           |
| ------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Shop closed, paused, busy | Allowed (N8)                                                                                 | Intended: the `ownerQuote` comment (`service:853-857`) drops the customer-only limits | Keep; offline also allowed                                     |
| **Plan paused (unpaid)**  | **Allowed**: `planPaused()` is only checked in `public/shop-reader.ts:103-113` for customers | Gap against T118 Q11 ("a paused shop takes no new orders")                            | Decision 15A: T174 refuses New orders while the plan is paused |
| Help mode                 | Allowed, audit-logged (`scope.interceptor.ts`)                                               | Admin could create owner orders                                                       | Keep online; refuse arming and offline uploads (decision 17)   |
| Demo and preview builds   | Mock adapters, no API                                                                        | Offline code must have a mock outbox                                                  | Mock `OutboxStore` in memory, demo never arms (section 6.8)    |
| Test shops (staging)      | Normal                                                                                       | Good for the pilot                                                                    | Pilot on a staging test shop first                             |

---

## 3. WebNegosyo lessons

Source: `codemedavid/webnegosyo-whitelabel` at the commit checked 2026-12-17, `docs/testing/pos-offline-audit.md` (2026-09-26, 12 fixed findings), `docs/plans/2026-11-10-pos-block-server.md`, `lib/offline/*`, the desktop `sync-engine.ts`, and commits 84994362, d9fa3b67, e187f6a6, 4d527a99, c6441878, 14d68c76.

| #   | Their problem                                                                                          | Root cause                                              | Our prevention (layer: mechanism)                                                                                                                                                                                 | Test that proves it                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| W1  | "Success" shown after the save failed (High)                                                           | UI showed success before the outbox write finished      | Client: persist before publish. The screen says "Saved" only after the IndexedDB transaction's `complete` event                                                                                                   | Unit: `OutboxStore.add` rejects → screen shows "Couldn't save on this phone" and keeps the basket     |
| W2  | A damaged ledger was read as empty, so queued sales vanished (High)                                    | One JSON blob, parse error treated as "no sales"        | Client: one IndexedDB record per sale; a record that fails Zod goes to a `quarantine` store with its raw bytes, never deleted                                                                                     | Unit: write a broken record → it moves to quarantine, others still send, count shows "1 needs a look" |
| W3  | A refused paid-status update removed the sale (High)                                                   | Refusal handling deleted the record                     | Client: refusals move the record to `needs_check`, never delete. Only a server "accepted" removes it from the send list (and it stays 7 days as `sent`)                                                           | Unit + E2E: server refuses → record still on the phone, visible in "Not sent"                         |
| W4  | Desktop records with no shop or deployment identity replayed into whichever store was signed in (High) | Records carried no shop id; DB was shared across logins | Client: one database per shop and user (`smartapp-offline:<shopId>:<userId>`); every record carries `shopId`, `userId`, `deviceId`. Server: refuses (Not found) a record whose `shopId` is not the session's shop | API test: sale from shop A sent with shop B's session → 404, nothing written                          |
| W5  | POS creation skipped the merchant access check (High)                                                  | Separate offline route without the guard                | API: the offline route has `@Can('orders:manage')` and the shop from `tenant_members` (hard rule 12); launch-guards sweep covers it                                                                               | Existing shop-wall sweep (`launch-guards.test.ts`) extended to the new route                          |
| W6  | Cached access restored after a real denial (High)                                                      | Session snapshot used on any error                      | Client: the saved session copy is used only when the API cannot be reached (network error or deadline), never after a 401/403                                                                                     | Unit: 401 → copy wiped, login page; network error → copy used                                         |
| W7  | Replay hung forever (Medium)                                                                           | No deadline                                             | Client: every send has an `AbortSignal` deadline (8 s), then backoff                                                                                                                                              | Unit with fake timers: hanging fetch → aborted at 8 s, retried later                                  |
| W8  | No retry trigger (Medium)                                                                              | Only on app start                                       | Client: retry on save, on `online`, on visible, every 20 s while queued, with backoff and jitter                                                                                                                  | Unit with fake timers                                                                                 |
| W9  | Duplicate bookkeeping after replay (Medium)                                                            | Client ran side effects one by one                      | API: all side effects in the one order transaction (already true)                                                                                                                                                 | API test: same sale 3 times → 1 order, 1 stamp, 1 daily count                                         |
| W10 | 29 register orders never deducted stock (commit e187f6a6)                                              | Fire-and-forget POST for stock                          | Same as W9: nothing is fire-and-forget                                                                                                                                                                            | Same                                                                                                  |
| W11 | Order date and number assigned at replay (remaining limit)                                             | Server used "now"                                       | API: business date and `placedAt` from the sale time (within the time window, 10.1)                                                                                                                               | API test: sale at 23:50, synced 00:10 next day → yesterday's date                                     |
| W12 | Cached offline authorization can't learn of revocation (remaining limit)                               | Inherent                                                | API: revoked device refused at sync; owner sees it; client: arming expires after the max offline time (decision 8)                                                                                                | API test: revoke device → upload refused `device_revoked`, phone keeps the sale                       |
| W13 | Old app builds refused at sync after a server rule change (block-server plan)                          | Server rule changed before app rollout                  | Process: the server accepts the current and previous outbox `v`; ship the app before the server tightens a rule                                                                                                   | Contract test: v1 and v2 records both accepted                                                        |
| W14 | Stock can't be judged at insert for written-behind sales; they flag `oversold_offline`                 | Inherent                                                | API: flag, don't fail (R1, R4)                                                                                                                                                                                    | API test: sold out → accepted with `sold_past_limit`                                                  |
| W15 | Offline edits, cancels and collections caused most of their reconcile code                             | Allowed offline                                         | Scope: v1 is append-only. No offline edit, cancel, collect or delete                                                                                                                                              | Lint/test: the offline sender only calls `POST /owner/orders/offline`                                 |
| W16 | JSON ledger O(n) per write, per-process mutex                                                          | One blob                                                | IndexedDB per-record writes; Web Locks leader for sending                                                                                                                                                         | Load test 3×200 (10.6)                                                                                |
| W17 | Forged "pin skipped" mark (commit c6441878)                                                            | Client-asserted approval                                | API never trusts a client flag for permission; v1 has no PIN                                                                                                                                                      | Review rule                                                                                           |
| W18 | A lapsed plan offline keeps the last known state (commit 14d68c76)                                     | Inherent                                                | Pack carries `planPaused`; arming refused when paused; server flags (decision 15)                                                                                                                                 | API test for scenario 9                                                                               |

**Should v1 allow offline edits, cancels or collections? No.** Their audit and block-server plan show that every one of these needs conflict rules against changes made online meanwhile (the order moved on, the customer already paid by GCash, a staff member cancelled it). Square, Shopify, Toast and Loyverse also block returns, refunds and voids offline (section 4). Append-only keeps the server rule simple: a new sale either exists once or not at all.

---

## 4. Research (checked 2026-12-17)

"Opened" means the page itself was read (through the cloud browser or its raw source on GitHub). "Search" means only a search result summary was read; see the could-not-verify list (section 10.5.2).

### 4.1 How the big POS apps do offline

| App         | What works offline                                                             | What doesn't                                                                                                                                              | Time or money limits                                                                                                                                                                           | How checked                                                                                                                                     |
| ----------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Square      | Card payments on Square readers, cash                                          | Tap to Pay on phone, manual card entry; no decline warning until upload                                                                                   | Upload within 72 h of starting the session (24 h recommended); owner sets a per-sale max ($1 to $50,000); pending payments are lost on sign-out, app delete, switching mode or location, reset | Opened: [Square: Process card payments with offline mode](https://squareup.com/help/us/en/article/7777-process-card-payments-with-offline-mode) |
| Shopify POS | Cash and custom payments                                                       | Customer search, edit or create; discount codes and automatic discounts; gift cards; tips; returns; voids                                                 | No stated time limit; logging out or turning off may lose orders                                                                                                                               | Search: Shopify Help Center "Offline mode" (help.shopify.com blocked from this environment)                                                     |
| Toast       | Orders and cash; offline check numbers per device = (device number + 2) × 1000 | Devices can't talk to each other; loyalty redemption; gift cards; guest lookup; sharing orders between devices; login and logout; Resync disabled         | "Don't uninstall, clear cache or log in/out"; add to an order only on the device that made it                                                                                                  | Opened via cloud browser: Toast Platform Guide, "Offline mode" (doc.toasttab.com)                                                               |
| Loyverse    | Sales; offline receipts marked "Unsynced"                                      | Sign out while unsynced; refunds; new or edited customers (recently registered ones can be added); open tickets don't sync; card terminals; stock display | None stated                                                                                                                                                                                    | Opened via cloud browser: Loyverse Help, "How Loyverse POS works offline" (help.loyverse.com)                                                   |

Common ground we copy: append-only, cash first, no refunds or edits offline, block logout with unsynced sales, per-device numbering, an upload window, a per-sale cap.

### 4.2 Browser storage

| Fact                                                                                                                                                                                                                                                                                                                                                | Source                                                                                                                                        | How checked                                 |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Two modes: best-effort (can be evicted) and persistent (`navigator.storage.persist()`); Chrome and Safari decide automatically, Firefox asks the user                                                                                                                                                                                               | MDN [Storage quotas and eviction criteria](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) | Opened (raw source on GitHub `mdn/content`) |
| Chromium origin quota up to 60% of disk; Firefox best-effort 10% of disk or 10 GiB group, persistent 50%                                                                                                                                                                                                                                            | same                                                                                                                                          | Opened                                      |
| Safari deletes script-written data after 7 days without user interaction when tracking prevention is on                                                                                                                                                                                                                                             | same                                                                                                                                          | Opened                                      |
| Safari 17+: browser-app origin quota up to 60% of disk, other apps 15%; overall 80%/20%; a Home Screen web app gets the same quota as the browser app; eviction is least-recently-used by origin; persistent mode excludes the origin; `persist()` granted by heuristics such as being opened as a Home Screen web app; handle `QuotaExceededError` | WebKit blog [Updates to Storage Policy](https://webkit.org/blog/14403/updates-to-storage-policy/) (2023-08-10)                                | Opened via cloud browser                    |
| Home Screen web apps have their own day counter for the 7-day rule (they are not cleared while used)                                                                                                                                                                                                                                                | WebKit blog 10218 "Full Third-Party Cookie Blocking and More" (2020)                                                                          | Search only; not confirmed for current iOS  |
| Chrome grants `persist()` from engagement, installed or bookmarked state, notification permission; ask on a user gesture                                                                                                                                                                                                                            | web.dev [Persistent storage](https://web.dev/articles/persistent-storage)                                                                     | Opened (raw source on GitHub)               |
| iOS 17.4 IndexedDB "Connection to Indexed Database server lost"; Resolved, Configuration Changed; reload fixes; reopen on `close`                                                                                                                                                                                                                   | WebKit bug [273827](https://bugs.webkit.org/show_bug.cgi?id=273827)                                                                           | Opened                                      |
| The same error outside iOS 17.4; closed as a duplicate of [309386](https://bugs.webkit.org/show_bug.cgi?id=309386) "Recover IndexedDB connections after network process crash without page reload" (Resolved, Fixed); the Safari version with the fix is not stated                                                                                 | WebKit bug [277615](https://bugs.webkit.org/show_bug.cgi?id=277615)                                                                           | Opened                                      |

**Plan impact.** Ask `persist()` at arming (a tap), show the result, refuse to arm on a browser tab that isn't installed on iPhone (decision 10), handle `QuotaExceededError` and the iOS "server lost" error by reopening once, and keep the outbox small (one sale is under 2 KB; 1,000 sales under 2 MB).

### 4.3 Network and background

| Fact                                                                                               | Source                                                                                    | How checked              |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------ |
| `navigator.onLine` true means "connected to a network", not "internet works" (a LAN counts)        | MDN [Navigator.onLine](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/onLine) | Opened (raw)             |
| Background Sync: not in Safari (to TP) or iOS (to 27.3), not in Firefox; Chrome, Edge, Samsung yes | [caniuse: Background Sync](https://caniuse.com/background-sync)                           | Opened via cloud browser |
| Web Locks: `navigator.locks.request(name, {ifAvailable})`; lock released when the tab closes       | MDN [Web Locks API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API)       | Opened (raw)             |

**Plan impact.** Never rely on Background Sync; sync only while the app is open (like WebNegosyo and Toast). Belief about "online" comes from request results plus a probe, with `navigator.onLine` as a hint only.

### 4.4 Idempotency and ids

| Fact                                                                                                                                                                                                                                                                                     | Source                                                                         | How checked |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ----------- |
| Stripe: a retry with the same key returns the first result; Stripe compares the parameters with the first request and errors if they differ; v1 keys are removed once at least 24 h old; it suggests V4 UUIDs or another random string with enough entropy, and no personal data in keys | [Stripe: Idempotent requests](https://docs.stripe.com/api/idempotent_requests) | Opened      |
| UUIDv7 = Unix time in milliseconds in the top 48 bits, then 74 random (or counter) bits; time-ordered; v4 = 122 random bits                                                                                                                                                              | [RFC 9562 §5.7](https://www.rfc-editor.org/rfc/rfc9562)                        | Opened      |

**Plan impact.** Keep `crypto.randomUUID()` (v4). Our `clientKey` is not a primary key (orders use `gen_random_uuid()`), so v7's index locality does not matter, and v7 would leak the sale time in the key. Ordering comes from `(deviceId, seq)`, not the key. Store a payload hash and flag a mismatch on replay, the way Stripe refuses one.

### 4.5 Libraries and engines

| Option                                                                      | Fit                                                                                                                                                                                                               | Source                                       | How checked                                                                |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------- |
| TanStack Query persist (`persistQueryClient`)                               | Reads only. Mutations can't resume after reload without `setMutationDefaults`; `maxAge` 24 h default; `gcTime ≥ maxAge`; `buster`                                                                                 | TanStack Query docs (raw on GitHub)          | Opened                                                                     |
| `@tanstack/offline-transactions` 1.2.1                                      | Needs TanStack DB (`@tanstack/db` ^1.0.0-rc.0, still a release candidate) collections; falls back to localStorage when IndexedDB fails; "a follower uses the normal online mutation path without an outbox entry" | TanStack DB docs (raw) + npm                 | Opened                                                                     |
| PowerSync, ElectricSQL, RxDB replication, Replicache/Zero                   | Sync a database or server tables to the device through their own service or direct Postgres replication                                                                                                           | Vendor docs (known)                          | Not re-opened; rejected on hard rule 13 (browser → NestJS → Postgres only) |
| Dexie 4                                                                     | Full IndexedDB wrapper, live queries, 32.8 KB gzip in our test                                                                                                                                                    | npm + local bundle test                      | Measured                                                                   |
| idb 8                                                                       | Promise wrapper over IndexedDB, 1.5 KB gzip                                                                                                                                                                       | npm + local bundle test                      | Measured                                                                   |
| Serwist precache + `NavigationRoute` / `navigateFallback`                   | Precache the app shell, serve `index.html` for SPA navigations                                                                                                                                                    | Serwist 9.5.15 package types                 | Read from the package types; docs site not opened                          |
| `fake-indexeddb` 6.2.9                                                      | Full IndexedDB in Node for Vitest                                                                                                                                                                                 | npm                                          | Checked                                                                    |
| Playwright `context.setOffline(true)`, `page.route` (abort, delay, fulfill) | E2E network faults                                                                                                                                                                                                | Playwright docs (known API, used in our e2e) | Known                                                                      |

**Plan impact.** Own small outbox on `idb`; no sync engine; no offline-transactions (its non-leader tabs have no offline, and it would pull a release-candidate database into the dashboard).

---

## 5. Conflicts, failures and what we do about each

Layers: **C** client (dashboard and `packages/data`), **S** service worker, **A** API (NestJS), **D** database, **P** process or people.

### 5.1 What is allowed offline in v1 (ranked by risk if we allowed it)

| Action                                                   | Allowed offline in v1?                   | What can go wrong                                                     | Prevention (layer)                                                                             | Server rule                                                                          | What staff see                                    | Test                                                          |
| -------------------------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------- | ------------------------------------------------------------- |
| Use a member's prize                                     | **No**                                   | Two phones give the same free item; prize spent twice                 | C: Use prize hidden offline; A: prize needs `take_prize()` live                                | Offline upload with `useReward` → refused `invalid_input` (never sent by the client) | "Prizes need internet" under the member           | API: offline payload with useReward → 422; E2E: switch hidden |
| Cancel, edit, collect payment, change steps of any order | **No**                                   | Conflicts with changes made online (WebNegosyo W15)                   | C: order panel buttons disabled offline with the reason (`ux.md` "a disabled button says why") | n/a                                                                                  | "Needs internet" on each disabled button          | E2E: offline → buttons disabled with words                    |
| GCash, Maya, bank or QR Ph sale                          | **No (recommended, decision 1)**         | No proof photo, no way to check the money arrived; owner can't verify | C: only Cash in the pay picker when offline                                                    | Offline upload must be `paymentMethod = cash`, `paid`                                | "Only cash works offline" note in Pay             | Unit: pay choices offline = cash                              |
| Pickup, delivery, scheduled orders                       | **No**                                   | Slots, delivery fees, notice days need live data                      | C: type picker shows Walk-in only offline                                                      | Offline upload must be `type = walk_in`, `handedOver = true`                         | "Walk-in only while offline"                      | API: other types → 422                                        |
| New member sign-up                                       | **No**                                   | Duplicate members, no email code possible                             | C: Add member hidden offline                                                                   | n/a                                                                                  | "Add members when back online"                    | E2E                                                           |
| Owner Allow-over (override) toggles                      | **No** (not needed)                      | n/a                                                                   | Offline sales always `allowOver` on the server and flag instead                                | `takeDailyCounts(..., true)`                                                         | Flag after sync                                   | API                                                           |
| Attach an existing member                                | **Yes (recommended, decision 2)**        | Member removed meanwhile; wrong member scanned                        | C: scan member QR or pick from the pack's member list (name + code only)                       | Member gone → accept without member, flag `member_removed`, no stamp                 | Member name on the slip; "Stamp after sending"    | API scenario 10                                               |
| Stamp for the member                                     | **Yes, given at sync**                   | Stamp twice, stamp period cap by wrong day                            | D: unique earned index; A: period by sale time (decision 7)                                    | One stamp per order                                                                  | "Stamp after sending", then "+1 stamp" after sync | API: 3 sends → 1 stamp                                        |
| Walk-in cash sale, handed over                           | **Yes**                                  | Lost, duplicated, wrong price, wrong day                              | Whole of section 6                                                                             | Section 6.7                                                                          | Offline label, "Saved on this phone"              | All of section 8                                              |
| Print the kitchen ticket or customer slip                | **Yes** (`window.print()` works offline) | Slip shows no receipt QR (needs server token)                         | C: offline slip variant (10.3)                                                                 | n/a                                                                                  | Slip says "Offline sale A-12 · not sent yet"      | E2E print preview                                             |
| Save receipt picture / Copy link                         | Picture yes (no QR); Copy link **no**    | Link needs the server token                                           | C: Copy link appears after sync                                                                | n/a                                                                                  | "Link ready after sending"                        | Unit                                                          |
| See today's orders                                       | **Yes, read-only, from the last copy**   | Stale list                                                            | C: last list + "Last updated 10:42 AM"                                                         | n/a                                                                                  | Banner "Offline. Showing orders from 10:42 AM"    | E2E                                                           |
| Change menu, settings, News, Members, Plan               | **No**                                   | Not needed at the counter                                             | C: existing offline notices                                                                    | n/a                                                                                  | Existing "Disabled while offline"                 | Existing                                                      |

### 5.2 The 40 failure cases (ranked by risk)

Risk: **H** loses money or sales, or doubles them; **M** wrong data the owner must fix; **L** annoying.

| #   | Failure                                                                                      | Risk | Allowed / handled in v1?               | What can go wrong                                    | Prevention (layer)                                                                                                                                               | Server rule                                                                                                         | What staff see                                                                                   | Test                                                       |
| --- | -------------------------------------------------------------------------------------------- | ---- | -------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| 15  | Response lost after the server saved                                                         | H    | Handled                                | Phone resends; a second order                        | C: same `clientKey` from the saved record; A: advisory lock + `unique (tenant_id, client_key)` replays                                                           | Replay returns the first order, `replayed: true`                                                                    | Nothing odd; sale turns "Sent"                                                                   | E2E `page.route` drops the answer after commit → 1 order   |
| 34  | Same sale sent twice at once (two tabs, retry overlap)                                       | H    | Handled                                | Two orders                                           | C: Web Locks leader; A: advisory xact lock serialises; D: unique constraint                                                                                      | Second call waits, then replays                                                                                     | Nothing                                                                                          | API: 2 concurrent + 3 serial sends → 1 order               |
| 6   | Crash or tab kill during the save                                                            | H    | Handled                                | Half-written sale, or customer told "saved" when not | C: one IndexedDB transaction per sale; success only on `complete` (W1)                                                                                           | n/a                                                                                                                 | If the write didn't finish, the basket is still there after reload ("Not saved. Try again")      | Unit: abort the transaction → no record, basket kept       |
| 1   | Browser evicts storage (best-effort mode)                                                    | H    | Prevented as far as the browser allows | Queue wiped                                          | C: `persist()` at arming; refuse to arm when not installed on iPhone; heartbeat reports `persisted` and queue size (10.3)                                        | Super Admin sees devices with old queues                                                                            | Arming screen says "Saved for good: Yes / No (sales may be lost if storage is low)"              | By hand on Android and iPhone; unit for the arming check   |
| 8   | Owner clears site data, uninstalls the app, or clears cache                                  | H    | Blocked by words, not by code          | Queue wiped                                          | C: arming screen and the "Not sent" badge warn; P: one-page guide (section 9, H)                                                                                 | Server knows the device's last reported queue; flags "device lost N sales" when it reappears empty or never returns | "Don't clear this app's data while sales are not sent"                                           | By hand                                                    |
| 10  | Phone lost, stolen or broken with unsent sales                                               | H    | Can't prevent                          | Sales gone                                           | C: send at once when online (outbox-first), so the queue is usually empty; A: heartbeat keeps last known queue count                                             | Owner and Super Admin see "Phone A: 4 sales not sent since 2:10 PM"                                                 | Settings › Devices shows the last known count                                                    | API: heartbeat stored; Super Admin view                    |
| 3   | Safari deletes data after 7 days without use (tracking prevention)                           | H    | Prevented                              | Queue wiped on a browser-tab device                  | C: iPhone devices must be installed to the Home Screen to arm (decision 10); max offline 72 h (decision 8)                                                       | n/a                                                                                                                 | "Install the app first" on iPhone arming                                                         | By hand                                                    |
| 37  | Staff thinks the sale failed and rings it again (new `clientKey`)                            | H    | Reduced                                | A real second order                                  | C: clear "Saved · Offline sale A-12" with sound and the number; the basket clears; the last 5 offline sales listed at the top of New order                       | Not a duplicate to the server; owner can cancel online                                                              | Big "Saved on this phone" state, list of unsent                                                  | Usability check by hand                                    |
| 5   | IndexedDB unavailable (private mode, blocked, old browser)                                   | H    | Prevented                              | No place to save                                     | C: arming opens and writes a test record; if it fails the device can't arm and New order stays online-only                                                       | n/a                                                                                                                 | "This browser can't keep offline sales. Use the installed app."                                  | Unit with IDB missing                                      |
| 2   | Storage full (`QuotaExceededError`)                                                          | H    | Handled                                | Save fails                                           | C: catch, keep basket, say what to do; arming refuses below 50 MB free (`estimate()`)                                                                            | n/a                                                                                                                 | "Phone storage is full. Free some space, then tap Place order again."                            | Unit: store throws quota → words shown, basket kept        |
| 12  | App update changes the record shape while sales are queued                                   | H    | Handled                                | New code can't read old sales                        | C: every record has `v`; readers for the current and previous `v`; unknown `v` → quarantine, never delete; S: new worker waits while sales are sending (6.5)     | A: accepts current and previous offline schema                                                                      | Nothing; or "1 sale needs a look"                                                                | Unit: v1 record read by v2 code; contract test             |
| 7   | A record is damaged or fails its schema                                                      | H    | Handled                                | Read as empty (W2)                                   | C: per-record parse; bad ones to `quarantine` with raw bytes; can be exported                                                                                    | n/a                                                                                                                 | "1 sale couldn't be read. Save a copy and send it to support."                                   | Unit                                                       |
| 20  | Logout with unsent sales                                                                     | H    | Blocked                                | Sales stranded                                       | C: logout checks the outbox; dialog "3 sales not sent yet" with Send now and Stay; no plain Log out until sent or saved as a file                                | n/a                                                                                                                 | Dialog                                                                                           | E2E: logout blocked while unsent                           |
| 21  | Another user or another shop logs in on the same device                                      | H    | Prevented                              | Sales replayed into the wrong shop (W4)              | C: database per shop and user; sender only sends the signed-in pair's database; A: record `shopId` must equal session shop, else Not found                       | 404 `not_found`, nothing written                                                                                    | Other shop's queue stays hidden until its owner logs in                                          | API cross-shop test; E2E switch login                      |
| 24  | Price changed while offline                                                                  | H    | Handled                                | Customer charged differently than recorded           | A: keep the signed pack price (10.1); flag `price_changed`                                                                                                       | Accept, flag                                                                                                        | After sync: "Price changed while offline" flag on the order                                      | API scenario 2                                             |
| 17  | Server 5xx, Railway outage or restart                                                        | M    | Handled                                | Sends fail repeatedly                                | C: backoff with jitter (5 s → 5 min cap), no attempt limit for network or 5xx (attempts only count for 4xx refusals)                                             | n/a                                                                                                                 | "Not sent · trying again"                                                                        | Unit with fake timers                                      |
| 14  | A request hangs (no timeout in `fetchApi` today)                                             | M    | Handled                                | Queue stuck (W7)                                     | C: 8 s `AbortSignal` per send; 4 s probe                                                                                                                         | n/a                                                                                                                 | Same as above                                                                                    | Unit: hanging fetch aborted                                |
| 13  | `navigator.onLine` says online but internet is down (Wi-Fi with no internet, captive portal) | M    | Handled                                | Sale waits on a dead request before falling back     | C: outbox-first means the sale is already saved; belief from request results + probe; `onLine` only a hint                                                       | n/a                                                                                                                 | Sale saved at once; "Sending…" turns "Offline" after the deadline                                | E2E: `page.route` abort with `setOffline(false)`           |
| 16  | Flaky network: some sends work, some don't                                                   | M    | Handled                                | Out-of-order arrival                                 | C: serial, oldest first; stop at first network failure; continue past a refusal; A: order by `(deviceId, seq)` for the label, by sale time for the day           | n/a                                                                                                                 | Count goes down one by one                                                                       | Property tests (10.6)                                      |
| 18  | Rate limit (429) during a big sync                                                           | M    | Handled                                | Sync stalls                                          | A: offline route gets its own limit (e.g. 120 per minute per device); C: 429 honours `Retry-After`                                                               | 429 with `Retry-After`                                                                                              | "Sending slowly…"                                                                                | API rate-limit test                                        |
| 19  | Login expires while offline (30-day refresh cookie)                                          | M    | Handled                                | 401 at sync                                          | C: 401 → keep queue, show "Log in to send 4 sales"; after login same user + shop → send                                                                          | 401                                                                                                                 | Login page with the count                                                                        | E2E: expired cookie → login → sends                        |
| 22  | Owner turns the device off (revoke) while it is offline                                      | M    | Handled                                | Device keeps selling                                 | C: arming expires after max offline time; A: revoked → `device_revoked`, nothing written                                                                         | Refused, kept on the phone                                                                                          | "This phone was turned off for offline sales. Show these 3 sales to the owner." with Save a copy | API test                                                   |
| 25  | Item hidden, archived or deleted while offline                                               | M    | Handled                                | FK error (R6)                                        | A: delete archives while offline is on (decision 13); hidden or archived items accepted and flagged `item_changed`                                               | Accept, flag                                                                                                        | Flag after sync                                                                                  | API scenario 2                                             |
| 26  | Sold out or daily limit reached meanwhile                                                    | M    | Handled                                | Refused today (R1, R4)                               | A: `allowOver`, flag `sold_past_limit`                                                                                                                           | Accept, flag                                                                                                        | Flag                                                                                             | API                                                        |
| 27  | Size or add-on removed                                                                       | M    | Handled                                | `invalid_options` (R3)                               | A: accept with the pack's name and price, `variant_id`/`option_id` null, flag `item_changed`                                                                     | Accept, flag                                                                                                        | Flag                                                                                             | API                                                        |
| 29  | Plan paused or lapsed                                                                        | M    | Decision 15A                           | Sales during a paused plan                           | A: flag `plan_paused`; arming refused while paused                                                                                                               | Accept, flag (recommended)                                                                                          | "Your plan is paused" on reconnect                                                               | API scenario 9                                             |
| 30  | Member removed while the sale waited                                                         | M    | Handled                                | FK on a removed member                               | A: member gone → sale without member, flag `member_removed`, no stamp                                                                                            | Accept, flag                                                                                                        | Flag                                                                                             | API scenario 10                                            |
| 31  | Stamp twice, or the period cap counted on the wrong day                                      | M    | Handled                                | Extra or missing stamp                               | D: unique earned index; A: period by sale time (decision 7)                                                                                                      | One stamp                                                                                                           | "+1 stamp" after sync                                                                            | API: sale yesterday + sale today, cap 1/day → both stamped |
| 32  | Prize used twice on two phones                                                               | M    | Prevented                              | Free item twice                                      | Prizes online only (5.1)                                                                                                                                         | 422                                                                                                                 | "Prizes need internet"                                                                           | API                                                        |
| 33  | Midnight: business date and order number                                                     | M    | Handled                                | Yesterday's sale in today's books                    | A: business date from sale time in Manila; number = next free for that day (decision 6)                                                                          | `next_order_no(saleDay)`                                                                                            | Order shows yesterday's date with "Sent late"                                                    | API scenario 5                                             |
| 9   | Phone clock wrong or wrong time zone                                                         | M    | Handled                                | Sale dated wrong day; bypass of the 72 h window      | C: record keeps device time and the last server-time offset; A: accept client time only inside the window (10.1), else use receive time and flag `time_adjusted` | Clamp + flag                                                                                                        | Flag                                                                                             | API: time 2 days ahead → clamped                           |
| 36  | Old app build sends an old record shape                                                      | M    | Handled                                | Refused (W13)                                        | A: accept current and previous `v`; P: ship app before tightening                                                                                                | 422 only for unknown `v`                                                                                            | "Update the app" with queue kept                                                                 | Contract test                                              |
| 35  | Order-number lock contention on a burst (3 devices × 200)                                    | M    | Measured                               | Slow sync                                            | D: `order_counters` row lock is per shop-day, short; A: one sale per request                                                                                     | n/a                                                                                                                 | Count goes down                                                                                  | Load test (10.6)                                           |
| 4   | iOS IndexedDB "server lost"                                                                  | M    | Handled                                | Save or read fails                                   | C: catch, reopen once, retry the write; if still failing, keep the basket and ask to reopen the app                                                              | n/a                                                                                                                 | "Close and reopen the app, then tap Place order again."                                          | Unit with a store that throws                              |
| 11  | Battery dies                                                                                 | M    | Same as 6                              | Same as 6                                            | Same as 6                                                                                                                                                        | n/a                                                                                                                 | Same                                                                                             | Same                                                       |
| 38  | Staff don't notice they are offline or that sales are waiting                                | M    | Handled                                | Sales stuck for days                                 | C: top bar chip "Offline · 3 not sent", New order banner, Home row; A: Super Admin view of old queues                                                            | n/a                                                                                                                 | Chip, banner                                                                                     | E2E                                                        |
| 40  | Owner misses storefront orders that came in during the outage                                | M    | Handled                                | Customer waits                                       | C: on reconnect, "6 new orders came in while you were offline" banner over Orders; existing order alert                                                          | n/a                                                                                                                 | Banner                                                                                           | E2E                                                        |
| 28  | Shop closed, paused or busy                                                                  | L    | Allowed (as today)                     | none                                                 | n/a                                                                                                                                                              | Owner orders already ignore open state (N8)                                                                         | Nothing                                                                                          | Existing                                                   |
| 39  | Customer wants the receipt link or QR                                                        | L    | After sync only                        | Customer leaves without link                         | C: offline slip without QR; Copy link after sync                                                                                                                 | n/a                                                                                                                 | "Link ready after sending"                                                                       | Unit                                                       |
| 23  | Help mode (Super Admin as owner)                                                             | L    | Refused                                | Admin arms a shop phone                              | A: arming and offline upload routes carry `@NotInHelp()` (`auth/decorators.ts:20`)                                                                               | Refused like other help-mode blocks                                                                                 | n/a                                                                                              | API                                                        |

---

## 6. Architecture

### 6.1 Where the code lives (decision 12)

| Option                                           | What                                                                                                                                                 | For                                                                                                                                                                                                      | Against                                                                                                |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **A (recommended)** `packages/data/src/offline/` | Engine (platform-free) in `offline/engine/`, web parts (IndexedDB, Web Locks, BroadcastChannel) in `offline/web/`, React hooks in `offline/hooks.ts` | `packages/data` is already "the API client, adapters, hooks"; screens keep importing only `@smartapp/data`; no new workspace package; Expo can import the engine later because it has no browser globals | `packages/data` grows; needs a lint wall so `engine/` never touches `window`, `indexedDB`, `navigator` |
| B New `packages/offline`                         | Its own package                                                                                                                                      | Cleanest wall; Capacitor or Expo imports only what they need                                                                                                                                             | One more package, build and tsconfig; hooks still need `@smartapp/data` for `fetchApi`                 |
| C Inside `apps/dashboard`                        | Next to the screen                                                                                                                                   | Fastest                                                                                                                                                                                                  | Native apps can't reuse it; breaks "shared code in packages"                                           |

Zod record shapes and the pure pricing check go to `packages/core/src/schemas/offline-sales.ts` and `packages/core/src/rules/offline-sale.ts` (no browser APIs, as `core` already is).

New lint wall (hard rule 4 style, tested like `tooling/lint-walls.test.ts`): files under `packages/data/src/offline/engine/**` may not use `window`, `document`, `indexedDB`, `localStorage`, `navigator`, `BroadcastChannel`, `caches`, `self`; they get those through the interfaces below.

### 6.2 Interfaces (engine side, no browser types)

```ts
// packages/data/src/offline/engine/ports.ts (plan)
export interface OutboxStore {
  /** Writes one sale; resolves only after the write is committed (IndexedDB `complete`, SQLite commit). */
  add(sale: OfflineSale): Promise<void>;
  /** Sales that still need sending, oldest first by (createdAt, seq). Bad records are moved to quarantine, never returned. */
  pending(limit: number): Promise<OfflineSale[]>;
  update(clientKey: string, patch: OfflineSalePatch): Promise<void>;
  counts(): Promise<{
    queued: number;
    sending: number;
    needsCheck: number;
    quarantined: number;
    oldestAt: string | null;
  }>;
  quarantine(): Promise<QuarantinedRecord[]>;
  /** Sent sales older than `before` are dropped (kept 7 days for the "Sent" list). Never drops unsent ones. */
  pruneSent(before: string): Promise<number>;
  nextSeq(): Promise<number>; // per device, in the same store, never reused
  exportAll(): Promise<string>; // JSON for "Save a copy"
}

export interface SnapshotStore {
  readPack(): Promise<OfflinePack | null>;
  writePack(pack: OfflinePack): Promise<void>;
  readSession(): Promise<SessionCopy | null>;
  writeSession(copy: SessionCopy | null): Promise<void>;
}

export interface Connectivity {
  /** 'online' | 'offline' | 'unknown'; unknown counts as online for sending, as offline for nothing. */
  state(): ConnectivityState;
  subscribe(fn: (s: ConnectivityState) => void): () => void;
  /** Report each request's result: success → online; network error or deadline → offline. */
  report(result: 'ok' | 'network_error' | 'timeout'): void;
  /** GET /health with a 4 s deadline while offline, every 10 s, plus on platform hints (online event, NetInfo, AppState). */
  probe(): Promise<ConnectivityState>;
}

export interface Clock {
  now(): Date;
  /** serverTime - deviceTime from the last good API answer (Date header), so the record can show both. */
  offsetMs(): number | null;
}

export interface DeviceIdentity {
  /** Random id made at arming (crypto.randomUUID), kept in the SnapshotStore; label from the server ("A", "B"). */
  get(): Promise<{ deviceId: string; label: string; armedAt: string; expiresAt: string } | null>;
}

export interface SenderLock {
  /** Web Locks on the web (one sender per shop+user across tabs); a plain mutex on native (one process). */
  runExclusive<T>(name: string, fn: () => Promise<T>): Promise<T | 'busy'>;
}
```

Web adapters (`offline/web/`): `idbOutboxStore`, `idbSnapshotStore`, `webConnectivity`, `webSenderLock` (Web Locks, with a no-lock fallback where `navigator.locks` is missing because the server is idempotent), `broadcastChanges` (BroadcastChannel so every tab's counts update). Mock adapters (`packages/data/src/mocks/offline.ts`): in-memory stores for demo and preview builds (hard rule 3).

### 6.3 Outbox record shape (Zod, in `packages/core`)

```ts
// packages/core/src/schemas/offline-sales.ts (plan)
export const OFFLINE_SALE_STATES = ['queued', 'sending', 'sent', 'needs_check'] as const;
export const OFFLINE_FLAGS = [
  'price_changed',
  'price_not_recognized',
  'item_changed',
  'sold_past_limit',
  'member_removed',
  'plan_paused',
  'time_adjusted',
  'over_cap',
  'late_sync',
  'key_reused',
] as const; // mirrored by a DB CHECK (hard rule 5)

export const SignedPriceSchema = z
  .object({
    ref: z.string().min(1).max(80), // "item:<id>" | "variant:<id>" | "option:<id>"
    price: z.number().int().min(0), // centavos
    tag: z.string().length(22), // HMAC-SHA256 truncated to 128 bits, base64url (10.1)
  })
  .strict();

export const OfflineSaleV1Schema = z
  .object({
    v: z.literal(1),
    clientKey: z.uuid(), // crypto.randomUUID(), made BEFORE the first write
    shopId: z.uuid(),
    userId: z.uuid(),
    deviceId: z.uuid(),
    seq: z.number().int().min(1), // per device, from OutboxStore.nextSeq()
    label: z.string().max(12), // "A-12"
    packId: z.string().min(1).max(40),
    createdAt: z.iso.datetime(), // device clock
    serverOffsetMs: z.number().int().nullable(),
    payload: OwnerOrderPayloadSchema, // existing schema; type must be walk_in
    pay: OwnerPaySchema, // existing; cash + paid in v1
    handedOver: z.literal(true),
    prices: z.array(SignedPriceSchema).min(1).max(200),
    totals: z
      .object({ subtotal: z.number().int(), discount: z.number().int(), total: z.number().int() })
      .strict(),
    payloadHash: z.string().length(64), // sha-256 hex of the canonical upload body
    state: z.enum(OFFLINE_SALE_STATES),
    attempts: z.number().int().min(0), // counts only 4xx refusals
    nextTryAt: z.iso.datetime().nullable(),
    lastError: ErrorCodeSchema.nullable(),
    result: z
      .object({
        orderId: z.uuid(),
        orderNo: z.number().int(),
        token: z.string(),
        flags: z.array(z.enum(OFFLINE_FLAGS)),
      })
      .strict()
      .nullable(),
  })
  .strict();

// What goes over the wire: the record minus local fields (state, attempts, nextTryAt, lastError, result).
export const OfflineSaleUploadSchema = z.discriminatedUnion('v', [
  OfflineSaleUploadV1Schema /*, V2 later */,
]);
```

Notes:

- No customer phone or email is stored in the record. A member is referenced by id only; the walk-in name stays as today's free text (optional).
- Money stays integer centavos; `totals` must equal the sum computed by `core` from `prices` (checked on the phone before saving and again on the server).
- IndexedDB layout: database `smartapp-offline:<shopId>:<userId>`, version 1, stores `sales` (key `clientKey`, indexes `by_state_created` on `[state, createdAt]`, `by_seq`), `meta` (deviceId, label, seq counter, armedAt), `pack`, `session`, `quarantine` (key auto, raw value + error).

### 6.4 Sync engine

```mermaid
stateDiagram-v2
  [*] --> queued: add() committed
  queued --> sending: leader picks oldest
  sending --> sent: 200 / 201 (new or replayed)
  sending --> queued: network error, timeout, 5xx, 429 (backoff, attempts unchanged)
  sending --> needs_check: 4xx refusal (attempts + 1), device_revoked, unknown version
  sending --> queued: 401 (wait for login, attempts unchanged)
  needs_check --> queued: owner taps Try again (after login, update, or fix)
  sent --> [*]: pruned after 7 days
```

Rules:

1. **Outbox-first on an armed device.** Place order → build the record → `OutboxStore.add()` → on commit show "Saved" with the label → kick the sender. If the device is online, the sale usually turns "Sent" within a second and shows the real order number. There is one write path, online or offline (no "try live then fall back" branch that could double-send).
2. **Unarmed devices keep today's path** (`useCreateOwnerOrder`, online only). The offline engine is not loaded for them (lazy import), so the dashboard bundle doesn't grow for shops without the flag.
3. **One sender.** `SenderLock.runExclusive('smartapp-outbox:<shopId>:<userId>')` with `ifAvailable: true`; a tab that doesn't get the lock only listens on BroadcastChannel. If Web Locks is missing, every tab may send; the server's lock and unique key make that safe.
4. **Serial, oldest first.** Stop the run at the first network error, timeout, 5xx or 429 (the next ones would fail too). Continue past a 4xx refusal (that sale goes to `needs_check`).
5. **Deadline and backoff.** 8 s `AbortSignal` per upload (bounds waiting, not the server's work: a timed-out sale may still commit, and the resend replays it). Backoff 5 s, 10 s, 20 s, 40 s … capped at 5 min, ±20% jitter. No attempt cap for network failures; 5 refusals of the same sale keep it in `needs_check` until a person taps Try again.
6. **Triggers.** After each save; `online` event; `visibilitychange` to visible; app start; every 20 s while anything is queued; a successful probe. Never Background Sync (not on iOS, section 4.3).
7. **Persist before publish, publish before remove.** A sale becomes `sent` only after the server's answer is parsed; it is pruned only 7 days later.
8. **Versioning.** The server accepts the current and previous `v`. The phone reads every `v` it has ever written (upgrade in the `idb` `upgrade` callback and in code), and quarantines unknown ones.
9. **Offline pack refresh.** On arming, on app start when online, and every 15 min while online. A pack older than the max offline time (decision 8) stops new offline sales ("Connect to refresh the menu"). A required-parts manifest (menu, prices with tags, payment choices, stamp card rule, member list if decision 2A) must be complete or the pack is not saved (WebNegosyo `offline-pack.ts`).
10. **Session copy.** Saved after each good session check: `{ userId, shopId, slug, role, shopName, savedAt }`, nothing secret (cookies stay httpOnly). Used by `loadShell` only when the API can't be reached; wiped on 401/403 or logout (W6). Valid up to the max offline time.

### 6.5 Service worker: open offline without breaking push or the new-version bar

Today: `apps/dashboard/src/sw/push-sw.ts` is push-only, built by `@serwist/vite` with `globPatterns: []` (`vite.config.ts:61-65`), registered only when the owner turns alerts on (`device-alerts.ts:104`), and calls `skipWaiting()` + `clients.claim()` (T117 Q2). The new-version code reloads once per build on `vite:preloadError`, only when online (`new-version.ts:34-46`).

Plan (T179):

1. **Same file name and scope.** Keep `/push-sw.js` with scope `/` so phones that already registered it for alerts get the new worker through a normal update, and push keeps working. The worker's source gets the precache and routes added; the push handlers stay as they are.
2. **Precache the app shell only:** `index.html`, the entry chunk, the shell, New order, Orders list and Settings › Devices chunks, fonts and icons. Not menu photos, not every route. Measured budget to set in T178 (target under 1.5 MB).
3. **SPA fallback:** a `NavigationRoute` to the precached `index.html`, with a denylist for `/api`, `/push-sw.js`, `/version.json`.
4. **API is never cached** (`NetworkOnly` for the API origin), so no stale orders or money come from the worker.
5. **Register when armed** (as well as when alerts are on).
6. **Updates without breaking queued sales.** Stop calling `skipWaiting()` on install for the precaching worker. The page shows the existing new-version reload only when the outbox has nothing in `sending`; it then posts `SKIP_WAITING` to the waiting worker and reloads. Old precached chunks stay until the new worker activates, so a page on the old build never asks for a deleted chunk while offline. The outbox lives in IndexedDB, not in the worker's caches, so updates never touch it.
7. **Menu photos (10.3):** `CacheFirst` runtime cache for shop images, 150 entries, 30 days, like the storefront (`apps/storefront/src/app/sw.ts`); missing photos show the item's initials.

### 6.6 API and database plan

**Endpoints (T177, T178):**

| Route                                                                   | Guard                                                    | What                                                                                                                                                            |
| ----------------------------------------------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /owner/offline/devices`                                           | `@Can('orders:manage')`, `@NotInHelp()`                  | Arm this device: body `{ deviceId, name, installed, persisted }`; answers `{ label, expiresAt, caps }`. Refused when the shop flag is off or the plan is paused |
| `GET /owner/offline/devices` / `POST /owner/offline/devices/:id/revoke` | `@Can('orders:manage')`                                  | Owner's Settings › Devices list and Turn off                                                                                                                    |
| `GET /owner/offline/pack`                                               | `@Can('orders:manage')`, `@NotInHelp()`                  | Offline pack: menu, signed prices, payment choices, stamp rule, member list (name + code), `planPaused`, `issuedAt`, `expiresAt`, `packId`                      |
| `POST /owner/orders/offline`                                            | `@Can('orders:manage')`, `@NotInHelp()`, own `@Throttle` | One sale per call (body `OfflineSaleUploadSchema`), answers `{ orderId, orderNo, token, flags, replayed }`                                                      |
| `POST /owner/offline/heartbeat`                                         | `@Can('orders:manage')`                                  | `{ deviceId, queued, oldestAt, needsCheck, quarantined, persisted, usageBytes, build }`                                                                         |

**Service flow for `POST /owner/orders/offline`** (reuses `createOwnerOrder`'s parts; one transaction):

1. Shop from `tenant_members` (as now). If `body.shopId` is not the session's shop → `not_found` (404). Device must exist for this shop and user, not revoked → else `device_revoked`.
2. `pg_advisory_xact_lock('order:<shop>:<clientKey>')` (the same lock as today, so an online and offline send of one key also serialise).
3. Existing order with this `client_key`? Compare stored `payload_hash`: same → answer it with `replayed: true`; different → answer it, add flag `key_reused`, log a warning (no customer data).
4. Verify each price tag (10.1). Recompute totals with `core`; if they differ from `body.totals` → flag `price_not_recognized` and keep the device's total (the cash taken).
5. Time: `placedAt = clamp(createdAt)` (10.1); `businessDate = manilaDate(placedAt)`; `nextOrderNo` for that date.
6. Lines: `writeLines` with the device's names and prices; missing variant or option → null id, flag `item_changed`; archived or hidden item → keep id, flag `item_changed`.
7. `takeDailyCounts(lines, businessDate, true)`; if a limit was passed → flag `sold_past_limit`.
8. Insert `orders` with `source 'owner'`, `origin 'offline'`, `device_id`, `device_seq`, `offline_label`, `client_placed_at`, `synced_at = now()`, `offline_flags`, `payload_hash`, `seen_at = now()`.
9. Member: exists → link and `completeAtCounter(order, placedAt)` → `earnStamp` with the period judged at `placedAt` (decision 7); gone → no member, flag `member_removed`.
10. Push to the member only if `now - placedAt < 24 h`; the `dedupe_key` stays unique per order.
11. Caps (10.1): over the per-sale or per-hour cap → flag `over_cap`.
12. Update `offline_devices.last_seen_at`, `last_seq`.

**Database (one migration in T177, founder yes needed, hard rule 8):**

- `offline_devices`: `id uuid pk` (the device's own random id), `tenant_id`, `user_id`, `label text` (A to Z then AA…), `name text`, `armed_at`, `expires_at`, `revoked_at`, `last_seen_at`, `last_seq int`, `last_queued int`, `last_oldest_at`, `persisted bool`, `build text`; `unique (tenant_id, label)`; RLS via `private.apply_shop_rls`; grants to `app_api`, `app_admin`.
- `orders` columns: `origin text not null default 'online' check (origin in ('online','offline'))`, `device_id uuid` (FK to `offline_devices` on delete set null), `device_seq int`, `offline_label text`, `client_placed_at timestamptz`, `synced_at timestamptz`, `offline_flags text[] not null default '{}'` with a CHECK that every element is in `OFFLINE_FLAGS`, `payload_hash text`; `unique (tenant_id, device_id, device_seq)` where `device_id is not null`.
- Shop flag: `shops.offline_sales boolean not null default false` (or a `shop_settings` field, whichever holds feature switches today; checked in T177).
- `stamp-ledger.ts:102-113` period: today it counts earned entries with `created_at >= periodStart(period, now)` and no upper bound. Change to: earned entries whose order's `placed_at` is inside `[periodStart(period, placedAt), next period start)` (code change, no migration, decision 7).
- `catalog.service.ts`: Delete archives instead of deleting while the shop flag is on (decision 13; no migration).

### 6.7 Server rules, summed up

| Situation                                       | Rule                                                                                           |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Same `clientKey` again (any time, forever)      | Replay the first order (`unique (tenant_id, client_key)` has no expiry, unlike `request_keys`) |
| Same key, different body                        | Replay the first order, flag `key_reused`                                                      |
| Price tag valid, price differs from today       | Keep the device price, flag `price_changed`                                                    |
| Price tag missing or invalid                    | Keep the device price, flag `price_not_recognized`                                             |
| Sold out, limit passed                          | Accept, flag `sold_past_limit`                                                                 |
| Item hidden or archived, size or add-on deleted | Accept, flag `item_changed`                                                                    |
| Member removed                                  | Accept without member, flag `member_removed`                                                   |
| Plan paused                                     | Accept, flag `plan_paused` (decision 15)                                                       |
| Device time outside the window                  | Use receive time, flag `time_adjusted`                                                         |
| Synced more than 72 h after the sale            | Accept, flag `late_sync`                                                                       |
| Over the sale or hourly cap                     | Accept, flag `over_cap`                                                                        |
| Not walk-in, not cash, prize used, unknown `v`  | Refuse `invalid_input` (the client never sends these)                                          |
| Device revoked or another shop                  | Refuse (`device_revoked` / `not_found`)                                                        |

Flags show on the order panel and as a "Check offline sales" row on Home with a filter in Orders.

### 6.8 Feature flag and arming

1. **Shop flag** `offline_sales`, default **off** (decision 14). Super Admin turns it on per shop for the pilot (Setup or the shop panel).
2. **Arming a device** (Settings › Devices › "Sell offline on this phone"), owner only, not in help mode. The arming screen checks and shows each line:
   - installed as an app (on iPhone required; on Android recommended),
   - IndexedDB works (writes and reads a test record),
   - `navigator.storage.persist()` asked on the tap; result shown,
   - at least 50 MB free (`storage.estimate()`),
   - a fresh offline pack downloaded,
   - plan not paused, shop flag on.
3. The server gives a label (A, B, C) and an expiry (`armedAt + max offline time`, renewed on every pack refresh).
4. The owner sees each device: label, name, last seen, unsent count, and Turn off.

### 6.9 Full flow

```mermaid
flowchart TD
  subgraph Phone[Dashboard on an armed phone]
    NO[New order screen] -->|core quote with pack prices| REC[Build OfflineSale v1: clientKey, seq, label, signed prices, totals, hash]
    REC --> ADD[OutboxStore.add: IndexedDB tx complete]
    ADD -->|committed| OK[Show Saved · A-12, clear basket, print slip]
    ADD -->|failed| ERR[Keep basket, say why]
    OK --> KICK[Kick sender]
    KICK --> LOCK{Web Lock held?}
    LOCK -- no --> LISTEN[Listen on BroadcastChannel]
    LOCK -- yes --> NEXT[Oldest queued sale]
    NEXT --> SEND[POST /owner/orders/offline, 8 s deadline]
    SEND -->|200| SENT[state sent, show order no., flags]
    SEND -->|network, timeout, 5xx, 429| WAIT[queued, backoff, stop run]
    SEND -->|4xx| CHECK[needs_check, continue]
    SEND -->|401| LOGIN[keep queue, ask to log in]
    SENT --> NEXT
    CHECK --> NEXT
  end
  subgraph Server[NestJS + Postgres, one transaction]
    G[Origin, session, Can orders:manage, NotInHelp, shop from tenant_members] --> DEV[Device armed and not revoked]
    DEV --> LK[advisory lock on clientKey]
    LK --> DUP{order with clientKey?}
    DUP -- yes --> REPLAY[return it, replayed]
    DUP -- no --> TAGS[verify price tags, recompute totals]
    TAGS --> TIME[clamp sale time, business date]
    TIME --> NUM[next_order_no for that date]
    NUM --> INS[insert order + lines + events, daily counts allowOver]
    INS --> STAMP[complete at counter, stamp once by sale time]
    STAMP --> PUSH[push_outbox if under 24 h]
    PUSH --> FLAGS[store flags, update device]
  end
  SEND -.-> G
  REPLAY -.-> SENT
  FLAGS -.-> SENT
```

---

## 7. Package proposal (hard rule 10: exact versions, at least 7 days old, founder yes for each)

Checked on the npm registry 2026-12-17. Bundle sizes were measured locally with esbuild 0.25.12 (minified, ESM, React and TanStack external, gzip -9) on a small entry using each library the way we would.

| Package                                                                            | Purpose                                                                                                                                                        | Version to pin                                      | Released   | Licence    | Bundle (min / gzip)                                       | Health                                                                                                                      | Self-written alternative                                                                         | Recommendation                                                                                                                         | Founder yes/no                         |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ---------- | ---------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `idb`                                                                              | Promise wrapper over IndexedDB for the web `OutboxStore` and `SnapshotStore`                                                                                   | 8.0.4                                               | 2026-10-06 | ISC        | 3.6 KB / **1.5 KB**                                       | By Jake Archibald (Chrome team); small, stable API, typed schemas                                                           | Raw IndexedDB with our own promise helpers (~150 lines; easy to get transaction lifetimes wrong) | **Yes**: tiny, typed, handles `blocked`/`blocking`/`terminated` events we need for the iOS "server lost" case                          | `idb 8.0.4 in packages/data: yes / no` |
| `dexie`                                                                            | Same, with live queries                                                                                                                                        | 4.4.7                                               | 2026-10-19 | Apache-2.0 | 100.5 KB / 32.8 KB                                        | Very mature (190 versions since 2014)                                                                                       | as above                                                                                         | **No**: 22× bigger for features we don't need (we have TanStack Query for live views)                                                  | `dexie: no`                            |
| `idb-keyval`                                                                       | Key-value only                                                                                                                                                 | 6.3.0                                               | 2026-07-08 | Apache-2.0 | 0.6 KB / 0.4 KB                                           | Same author as idb                                                                                                          | n/a                                                                                              | **No**: no indexes or multi-store transactions; the outbox needs both                                                                  | `idb-keyval: no`                       |
| `fake-indexeddb`                                                                   | IndexedDB in Node for Vitest and the scenario runner                                                                                                           | 6.2.9                                               | 2026-12-04 | Apache-2.0 | devDependency (0 KB shipped)                              | Passes most of the W3C IndexedDB tests; widely used                                                                         | None realistic                                                                                   | **Yes**, devDependency of `packages/data`                                                                                              | `fake-indexeddb 6.2.9 (dev): yes / no` |
| `fast-check`                                                                       | Property tests: random sequences of sell, reload, crash, resend (10.6)                                                                                         | **4.11.0**                                          | 2026-11-21 | MIT        | devDependency                                             | Mature; 5.0.0 (2026-12-16), 5.0.1 and 4.11.1 (2026-12-17) are under 7 days old, so not allowed yet                          | Hand-written random loops with a seeded PRNG (no shrinking: failures are hard to read)           | **Yes**, devDependency; move to 5.x after 2026-12-24 only if needed                                                                    | `fast-check 4.11.0 (dev): yes / no`    |
| `@tanstack/react-query-persist-client` + `@tanstack/query-async-storage-persister` | Keep the last Orders list and Home cards on disk for offline reading                                                                                           | 5.104.1 (same as installed `@tanstack/react-query`) | 2026-10-02 | MIT        | 2.5 KB / 1.2 KB                                           | Official TanStack                                                                                                           | Our own `SnapshotStore` keeps only what New order and the read-only Orders list need             | **No for v1**: we only need the pack and today's list; our `SnapshotStore` is smaller and has no 24 h `maxAge` trap. Revisit for MVP B | `TanStack persist: no (v1)`            |
| `@tanstack/offline-transactions`                                                   | Outbox + leader election                                                                                                                                       | 1.2.1                                               | 2026-11-11 | MIT        | needs `@tanstack/db` (1.0.0-rc.1.10, a release candidate) | Young (first release 2025-10-02)                                                                                            | Our engine (section 6.4)                                                                         | **No**: needs TanStack DB collections; a non-leader tab has no offline; falls back to localStorage                                     | `offline-transactions: no`             |
| `uuidv7`                                                                           | Time-ordered ids                                                                                                                                               | 1.2.1                                               | 2026-03-22 | Apache-2.0 | 4.8 KB / 1.8 KB                                           | Fine                                                                                                                        | `crypto.randomUUID()` (built in)                                                                 | **No**: `clientKey` is not a primary key; order comes from `(deviceId, seq)`; v7 would leak sale time                                  | `uuidv7: no`                           |
| PowerSync, RxDB, ElectricSQL, Replicache/Zero                                      | Sync engines                                                                                                                                                   | n/a                                                 | n/a        | various    | large                                                     | n/a                                                                                                                         | n/a                                                                                              | **No**: they sync tables to the device or talk to Postgres outside NestJS (hard rule 13)                                               | `sync engines: no`                     |
| Native APIs (no package)                                                           | `crypto.randomUUID`, `crypto.subtle.digest` (payload hash), `navigator.locks`, `BroadcastChannel`, `navigator.storage.persist/estimate`, `AbortSignal.timeout` | built in                                            | n/a        | n/a        | 0                                                         | In current Chrome and Safari 16 or newer (Web Locks and BroadcastChannel since Safari 15.4, `AbortSignal.timeout` since 16) | n/a                                                                                              | **Use**                                                                                                                                | n/a                                    |
| Already installed                                                                  | `@serwist/vite` 9.5.15 (precache, `NavigationRoute`), `zod`, `@tanstack/react-query` 5.104.1, Playwright, Vitest, supertest, k6 (Docker), `@nestjs/throttler`  | as pinned                                           | n/a        | n/a        | n/a                                                       | n/a                                                                                                                         | n/a                                                                                              | **Reuse**                                                                                                                              | n/a                                    |

Total new code shipped to the browser: about 1.5 KB gzip (idb) plus our engine (estimated 6 to 9 KB gzip), loaded only on armed devices.

---

## 8. Test plan

### 8.1 Unit (Vitest + `fake-indexeddb`, `packages/data` and `packages/core`)

| ID  | Test                                                                                                            |
| --- | --------------------------------------------------------------------------------------------------------------- |
| U1  | `OutboxStore.add` resolves only after commit; an aborted transaction leaves no record                           |
| U2  | A record failing Zod moves to `quarantine` with raw bytes; others still listed                                  |
| U3  | `pending()` returns oldest first by `(createdAt, seq)`; `nextSeq()` never repeats across reopen                 |
| U4  | Quota error on `add` → typed `storage_full`; basket kept                                                        |
| U5  | "Server lost" error → reopen once and retry; second failure → `storage_lost`                                    |
| U6  | Sender: network error stops the run; 4xx continues to the next sale; 401 keeps queue; 429 honours `Retry-After` |
| U7  | Deadline: a fetch that never answers is aborted at 8 s (fake timers); backoff 5 s → 5 min with jitter bounds    |
| U8  | Two engines on one fake store with a fake `SenderLock` → only one sends                                         |
| U9  | v1 record read by v2 code; unknown `v` quarantined                                                              |
| U10 | `core` offline pricing: totals from signed prices equal `quote()` for the same pack (food and retail fixtures)  |
| U11 | Session copy used on network error, wiped on 401/403 (W6)                                                       |
| U12 | Payload hash is stable for the same sale (canonical JSON)                                                       |
| U13 | Arming check: each failing condition gives its own words                                                        |
| U14 | Pruning never drops unsent sales                                                                                |

### 8.2 Contract (mock vs API adapters, as `docs/api.md` requires)

| ID  | Test                                                                                      |
| --- | ----------------------------------------------------------------------------------------- |
| K1  | Mock and API offline adapters return the same shapes for pack, devices, upload, heartbeat |
| K2  | Upload schema v1 and v2 both parse on the server (when v2 exists)                         |

### 8.3 API + SQL (supertest on local Supabase, `apps/api/test/integration/offline-sales.test.ts`; pgTAP for constraints)

| ID  | Test                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------- |
| A1  | Same `clientKey` sent 3 times serially → 1 order, 1 stamp, 1 daily count, 1 push row                    |
| A2  | Same `clientKey` sent 5 times concurrently (`Promise.all`) → 1 order                                    |
| A3  | Same key, different body → first order returned, flag `key_reused`                                      |
| A4  | Price changed after the pack → accepted at the pack price, flag `price_changed`                         |
| A5  | Forged price tag → accepted at the device price, flag `price_not_recognized`                            |
| A6  | Item archived / size deleted / sold out / limit reached → accepted with the right flag                  |
| A7  | Sale at 23:50 Manila synced at 00:10 → yesterday's business date, next number of yesterday              |
| A8  | Stamp period 1 per day: yesterday's sale and today's sale both stamped once                             |
| A9  | Member removed → no member, no stamp, flag `member_removed`                                             |
| A10 | Plan paused → per decision 15                                                                           |
| A11 | Device revoked → `device_revoked`, nothing written                                                      |
| A12 | Shop A record with shop B session → 404, nothing written (added to the `launch-guards` shop-wall sweep) |
| A13 | Help mode → refused                                                                                     |
| A14 | Not walk-in, not cash, prize used, unknown `v` → 422                                                    |
| A15 | Client time 2 days in the future → receive time, flag `time_adjusted`                                   |
| A16 | Over the per-sale cap → accepted, flag `over_cap`                                                       |
| A17 | Rate limit on the offline route answers 429 with `Retry-After`                                          |
| A18 | pgTAP: `offline_flags` CHECK, `unique (tenant_id, device_id, device_seq)`, RLS on `offline_devices`     |

### 8.4 End to end (Playwright, dashboard against the local API)

| ID  | Test                                                                                                                                     |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| E1  | Arm device → `setOffline(true)` → sell 5 → reload → still 5 queued → `setOffline(false)` → 5 orders on the server, labels become numbers |
| E2  | `page.route` fulfils the upload, then drops the answer after the server committed → phone resends → 1 order                              |
| E3  | Two tabs open → only one sends (count requests per key)                                                                                  |
| E4  | Logout blocked while 2 sales are unsent; Send now clears it                                                                              |
| E5  | Cold start offline (worker precache) opens New order with the saved session and pack                                                     |
| E6  | New build deployed while sales are queued → reload waits until nothing is `sending`; queue intact after reload                           |
| E7  | Push still arrives after the worker update (existing push e2e kept green)                                                                |
| E8  | 390 px and 1280 px screenshots of: arming, Saved state, Not sent list, flags on the order panel                                          |

### 8.5 By hand

On a cheap Android phone (Chrome, installed) and an iPhone (Home Screen app): arm, airplane mode, sell 10, force-close, reopen, reload, turn the phone off and on, reconnect, check 10 orders and stamps; check `persist()` result; print a slip with RawBT; leave the iPhone 3 days, then sync. Full checklist in 10.6.5.

### 8.6 Observability

Server (pino, no customer data): `offline_sale_received`, `offline_sale_replayed`, `offline_sale_flagged{flag}`, `offline_sale_refused{code}`, sync lag (`synced_at - client_placed_at`) in buckets, `offline_device_heartbeat`. Client: heartbeat fields (section 6.6). Super Admin view in 10.3.

---

## 9. Build phases (T174 onward)

Each task follows AGENTS.md "Every task": plan first, one task at a time, checks green, screenshots at 390 and 1280 px, one PROGRESS line, one CHANGELOG line, decisions recorded. T174 and T175 fix bugs that happen today, online, and ship before launch. The offline work starts after them and reaches shops only at T183.

| Task                                                                | What                                                                                                                                                                                                                                                                            | Needs                                                                | Done when                                                                                                                  |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **T176** Offline engine foundation                                  | `packages/core`: `OfflineSale` schemas, `OFFLINE_FLAGS`, offline pricing check. `packages/data/src/offline`: ports, engine (sender, backoff, states), `idb` stores, Web Locks and BroadcastChannel adapters, mock adapters; lint wall for `engine/`                             | Decisions 12, 16, 20; packages `idb`, `fake-indexeddb`, `fast-check` | U1–U14 pass; lint-wall fixture test passes; no screen changed                                                              |
| **T174** Paused plan: no New orders (online fix, before launch)     | API: `createOwnerOrder` refuses with a new `plan_paused` code when `planPaused()` is true (demo shops exempt, as today); New order shows "Plan paused" with Pay, like T140                                                                                                      | Decision 15 (answered A)                                             | API test: paused live shop refused, demo shop allowed, edits of existing orders still allowed; screenshots 390 and 1280 px |
| **T175** No double order after a reload (online fix, before launch) | New order saves its basket with its `clientKey` on the phone before sending, restores both after a reload, finishes an interrupted send with the same key (the server returns the first order if it was made), and clears them only after the server confirms                   | none                                                                 | E2E: reload while the create request is held → 1 order; unit for the saved draft                                           |
| **T177** Devices and offline pack (one migration)                   | Migration: `offline_devices`, `orders` offline columns, shop flag. Routes: arm, list, revoke, pack (signed prices), heartbeat; `OFFLINE_PACK_KEY` env checked by Zod at start                                                                                                   | Founder one-word yes on the migration; decisions 4, 8, 9, 10, 14, 17 | pgTAP A18; API A11–A13; types regenerated from the CI diff                                                                 |
| **T178** Offline upload endpoint                                    | `POST /owner/orders/offline` (6.6), stamp period by sale time, Delete archives while the flag is on, `@Throttle`                                                                                                                                                                | Decisions 3, 6, 7, 13                                                | API A1–A10, A14–A17 green; launch-guards sweep includes the route                                                          |
| **T179** Open offline                                               | Dashboard worker precache + SPA fallback (6.5), session copy, update waits for sending                                                                                                                                                                                          | none new                                                             | E5–E7; push e2e still green; dashboard bundle measured                                                                     |
| **T180** New order offline UI                                       | Settings › Devices (arm, list, Turn off), New order offline mode (walk-in, cash, member scan), Saved state with label, Not sent list, top-bar chip, logout guard, offline slip, flags on the order panel, Home "Check offline sales" row, reconnect banner. Words in `words.ts` | Decisions 1, 2, 5, 11, 18                                            | E1–E4, E8; 0 console errors; food and retail shop; 390 and 1280 px screenshots                                             |
| **T181** Automated scenario tests                                   | Scenario runner, property tests, burst test, CI wiring (10.6)                                                                                                                                                                                                                   | fast-check yes                                                       | All 10 timelines automated; nightly job green 3 nights in a row                                                            |
| **T182** Watch and support                                          | Heartbeat counters, Super Admin "Devices with old queues", one-page shop guide (Phase H)                                                                                                                                                                                        | none                                                                 | Super Admin view on staging shows a test device                                                                            |
| **T183** Pilot and widen                                            | Staging test shop → one real shop (flag on) for 2 weeks → widen                                                                                                                                                                                                                 | Founder picks the pilot shop                                         | By-hand checklist (10.6.5) passed on Android and iPhone; 0 lost or doubled sales in the pilot                              |

### Phase H: rollout

1. **Flag** off for everyone (decision 14).
2. **Staging pilot**: a staging test shop, two devices (one Android, one iPhone), the full by-hand checklist.
3. **Live pilot**: one friendly paying shop, one device armed, 2 weeks. Daily look at the Super Admin devices view and the flags.
4. **Widen**: shops that ask for it, then everyone on Starter with the switch in Settings (still off until the owner arms a device).
5. **Stop rule**: any lost or doubled sale → flag off for all, fix, restart from step 2.

### One page for the shop: "What works without internet"

> **Selling without internet**
>
> When this phone has no internet, New order still works for walk-in customers paying cash.
>
> - Each sale is saved on this phone and gets a short number like **A-12**. Its real order number comes when the phone is back online.
> - Members: scan their QR. Their stamp is added when the sale is sent.
> - These need internet: GCash, Maya and bank payments, pickup and delivery, prizes, new members, changing or cancelling orders.
> - Keep the app open when you get internet back so the sales can be sent. The top bar shows "3 not sent" until they are.
> - **Don't** log out, clear the app's data, delete the app, or reset the phone while sales are not sent. You would lose them.
> - Connect at least once every 3 days. After that the phone stops taking offline sales until it gets the newest menu.
> - The slip says "Offline sale". Prices are the ones on your phone when you sold.

---

## 10. Decisions for the founder

**Answered 2026-12-17: 1A to 20A (every recommended option), recorded in `docs/decisions.md`.** ★ marks the recommended option.

1. **What can be sold without internet?**
   A ★ Walk-in sales paid in cash only.
   B Cash, plus GCash and Maya marked "check the payment later".
   C Everything, including pickup and delivery.
   _Why A:_ every big POS starts with cash only; a transfer can't be checked offline.

2. **Members without internet?**
   A ★ Scan the member's QR (or pick from a saved name list); the stamp is added when the sale is sent; no prizes offline.
   B No members offline.
   C Members and prizes offline.
   _Why A:_ keeps the stamp card working (our main selling point) without the risk of a prize used twice.

3. **The menu price changed while the phone was offline. Which price counts?**
   A ★ The price the customer paid on the phone; the order gets a "Price changed" note.
   B Today's price, set when the sale is sent.
   _Why A:_ the cash is already in the drawer; B would make the books disagree with the drawer.

4. **How does the server know an offline price was real?**
   A ★ Each price in the phone's menu copy carries a short signature from our server; no new table.
   B The server keeps a copy of every menu it sent to a phone (a new table).
   C A price history table, written on every price change.
   _Why A:_ no database growth, nothing to clean up; a phone can't invent a price.

5. **What does an offline sale show before it has a real order number?**
   A ★ A short label like "A-12" (phone letter and count); the real number replaces it after sending.
   B Big numbers per phone like Toast (3001, 3002).
   C Nothing until it is sent.
   _Why A:_ short, readable, never clashes with real numbers.

6. **A sale made at 11:50 PM is sent the next morning. Which day and number?**
   A ★ The day it was sold, with the next free number of that day.
   B The day it was sent, with that day's next number.
   _Why A:_ daily sales totals stay right; WebNegosyo's B was a known problem.

7. **Stamp limits like "1 stamp per day": count by which time?**
   A ★ The time of the sale.
   B The time it reached the server (today's behaviour).
   _Why A:_ with B a member can lose yesterday's stamp because it arrived today.

8. **How long can a phone sell without connecting?**
   A ★ 3 days. After that it stops taking offline sales until it connects; sales already made are always accepted (marked "Sent late").
   B 1 day.
   C No limit.
   _Why A:_ Square uses 72 hours; it also limits the risk if a phone is lost.

9. **Limits per offline sale and per hour?**
   A ★ Up to ₱5,000 per sale and 60 sales per hour per phone; the owner can lower them.
   B No limits.
   C ₱2,000 per sale and 30 per hour.
   _Why A:_ covers a normal counter sale; stops a stolen or misused phone from making large fake sales.

10. **Which phones can sell offline?**
    A ★ Only phones the owner turns on in Settings › Devices; an iPhone must be the installed app; each phone shows there with Turn off. Staff phones (MVP B) follow the same rule.
    B Any logged-in phone.
    _Why A:_ a browser tab on iPhone can lose its data after 7 days; the owner can see and stop every phone.

11. **Log out while sales are not sent?**
    A ★ Blocked until they are sent, with Send now (and Save a copy if sending keeps failing).
    B A warning, then log out anyway.
    _Why A:_ logging out is how Square and Shopify users lose offline sales.

12. **Where does the offline code live?**
    A ★ `packages/data/src/offline` (with a rule that the core part never touches browser-only features).
    B A new `packages/offline`.
    C Inside the dashboard app.
    _Why A:_ no new package to maintain; a native app can still reuse it.

13. **Deleting a menu item while offline selling is on?**
    A ★ Delete hides the item (archives it) instead, so a phone's older menu copy never points at a missing item. No database change.
    B Change the database so old order lines can lose their item.
    _Why A:_ no migration; the owner sees no difference.

14. **Offline selling switch, default?**
    A ★ Off for every shop; we (Super Admin) turn it on per shop for the pilot.
    B On for every shop.

15. **A shop's plan is paused (not paid). Can the owner still make New orders?** (Today: yes, which goes against decision T118 Q11.)
    A ★ No new orders online while paused; offline sales made before the phone knew are accepted with a "Plan paused" note; phones can't be turned on while paused.
    B Keep today's behaviour (owner can still sell).
    C Also refuse offline sales made while paused.
    _Why A:_ matches T118 Q11 without losing cash sales already made.

16. **Which helper for on-phone storage?**
    A ★ `idb` (1.5 KB).
    B `dexie` (33 KB).
    C Write our own.

17. **Help mode (Super Admin acting as the owner)?**
    A ★ Help mode can't turn on a phone or send offline sales.
    B Allowed.

18. **The paper slip for an offline sale?**
    A ★ Print it with "Offline sale A-12" and "Not a receipt"; no QR until it is sent.
    B Don't print until it is sent.

19. **BIR question (for later, not blocking v1):** do shops that use our order slip as their sales record need a BIR-accredited POS (Permit to Use)?
    A ★ Keep "Not a receipt" on every slip and ask an accountant before we sell the MVP B POS.
    B Look into it now.
    _(You deferred DTI and BIR earlier; this only records the question. Sources in 10.3.)_

20. **New packages (all exact versions, older than 7 days)?**
    A ★ `idb` 8.0.4, plus test-only `fake-indexeddb` 6.2.9 and `fast-check` 4.11.0.
    B `idb` and `fake-indexeddb` only (no random property tests).
    C None (write our own storage helper, fewer tests).

---

## 10.1 Security

**S1. Only prices that really existed.** The server honours a device price only if it was in a menu copy (offline pack) the server itself issued, inside that copy's time window.

| Option                   | How                                                                                                                                                                                                                                                    | Cost                                                                                                                          | Weakness                                                                                                | Pick                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------- |
| Signed price tags (HMAC) | Each price in the pack carries `tag = base64url(HMAC-SHA256(OFFLINE_PACK_KEY, shopId \| packId \| expiresAt \| ref \| price))` cut to 128 bits. `packId` encodes `issuedAt`, `expiresAt` and the key id, so the server needs no storage to check a tag | No migration, no table, ~22 bytes per price (a 200-price menu adds ~6 KB to the pack), one env secret, microseconds per check | A pack can't be withdrawn early (bounded by its expiry); key rotation needs a key id (kept in `packId`) | **★ Recommended**           |
| Pack table               | Server stores each pack's price list (jsonb) and the sale names `packId`                                                                                                                                                                               | One migration, ~1 row per device per 15 min, prune after 7 days                                                               | Storage and cleanup job; a query per sale                                                               | Fallback if HMAC is refused |
| Price history            | A row per price change; server checks the sale price existed at the sale time                                                                                                                                                                          | One migration, writes in the catalog service on every edit                                                                    | Trusts the sale time (forgeable within the window); more code paths                                     | No                          |

The phone never sees the key. The key lives in Railway env (`OFFLINE_PACK_KEY`, 32 random bytes, plus `OFFLINE_PACK_KEY_ID`), checked by the API's Zod env at start (hard rule 9).

**S2. Mismatch: accept but flag.** A tag that fails, or totals that don't match the tagged prices, never refuses a sale (the cash is taken). The order is saved at the device's price with `price_not_recognized`, shown in red on the order panel and on Home ("1 offline sale has a price we don't recognise"), and counted in the Super Admin view.

**S3. Client time only within a window.** Accept `createdAt` if it lies within `[pack.issuedAt − 5 min, min(pack.expiresAt, receivedAt) + 5 min]` and does not go backwards against an earlier `seq` from the same device. Otherwise `placedAt` is clamped to the nearest edge of the window and the sale gets `time_adjusted`. `serverOffsetMs` is stored for support.

**S4. Caps per device.** Per sale (₱5,000) and per hour (60 sales) by default (decision 9), sent in the arming answer. The phone stops an offline sale over the sale cap before saving ("Over ₱5,000: needs internet"); the server flags `over_cap` if one arrives anyway (old app, changed cap).

**S5. Device id the owner can see and turn off.** Made with `crypto.randomUUID()` at arming, stored in the phone's IndexedDB `meta`, registered in `offline_devices` with a letter label. It is not a fingerprint (no hardware ids). Settings › Devices lists label, name, last seen, unsent count, and Turn off. Turned off → its uploads are refused `device_revoked`; the phone keeps those sales and offers Save a copy.

Also: the offline route has its own `@Throttle`; logs carry shop id, device label, counts and flags only (hard rule 12, no customer names or phones).

---

## 10.2 Scenario timelines

Times are Manila. "Phone A" is the PWA. "Phone B" is the later Expo app (or a second PWA, which behaves the same).

**1. Two devices: Phone A offline 2 days, Phone B online.**

| When                  | Phone A (PWA, offline)                   | Phone B (Expo, online)                | Server                                                                                                                                  |
| --------------------- | ---------------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Mon 9:00              | Armed, pack issued (expires Thu 9:00)    | Armed                                 | Devices A, B                                                                                                                            |
| Mon 10:00 – Tue 18:00 | 80 cash sales, labels A-1…A-80           | 120 live sales, numbers 1…60 each day | Orders from B only                                                                                                                      |
| Wed 8:00              | Connects; sends A-1 first, then in order | Keeps selling                         | A-1…A-40 get Monday's numbers after Monday's last (61…100), A-41…A-80 Tuesday's (61…100); flags `late_sync` where over 72 h (none here) |
| Result                | Labels turn into numbers; "All sent"     | No effect                             | 200 orders, each once; daily totals right per day                                                                                       |

**2. Menu changes while Phone A is offline.**
Mon 9:00 pack (Burger ₱120). 10:00 owner on Phone B sets Burger ₱130 and archives Fries. 11:00 Phone A sells Burger + Fries for ₱190 (old prices). 14:00 Phone A connects. Server: tags valid → ₱190 kept; flags `price_changed` (Burger) and `item_changed` (Fries, archived). UI: order shows ₱190 with two notes; Home "2 offline sales to check". Phone A refreshes the pack: Burger ₱130, Fries gone.

**3. A device never comes back.**
Phone A armed Mon, heartbeat Mon 18:00 "queued 4, oldest 17:10". Phone falls in water Tue. Server: Thu 18:00 (72 h) marks the device "not seen"; Super Admin view lists "Kanto Smash · A · 4 not sent since Mon 17:10"; owner sees the same in Settings › Devices with a note "These 4 sales may be lost". Nothing else can be done; this is why outbox-first sends at once when online.

**4. The same sale sent twice at once.**
Tab 1 holds the Web Lock and sends A-7; at the same moment a retry from a stale Tab 2 (no Web Locks on an old browser) sends A-7. Server: both take the advisory lock on `order:<shop>:<key>`; the first inserts; the second waits, then finds the order and replays it (`replayed: true`). UI: A-7 shows "Sent · #42" in both tabs (BroadcastChannel).

**5. Midnight and the business-day cut-off.**
23:50 Phone A sells offline (A-15). 00:05 it connects. Server: `createdAt` 23:50 is in the window → business date = yesterday, number = yesterday's last + 1, `placed_at` 23:50, `synced_at` 00:05. Yesterday's sales report gains one sale; a note "Sent late" shows if a report was already viewed. Stamp period (per day) counts yesterday.

**6. Logout, or another shop's login.**
Phone A has 3 unsent. Owner taps Log out → dialog "3 sales not sent yet" (Send now / Stay; Save a copy after a failed send). Later a different owner logs into their own shop on the same phone: they get their own database (`smartapp-offline:<shopB>:<userB>`); shop A's 3 sales stay hidden and unsent until shop A's owner logs back in. If someone forces shop A's record with shop B's session, the server answers Not found.

**7. App update while sales are queued.**
Phone A offline with 5 queued; a new build is deployed. Phone A can't see it (offline). 12:00 it connects: the sender starts; `version.json` shows a new build; the page waits until nothing is `sending`, then tells the waiting worker to activate and reloads. The 5 sales were in IndexedDB, not in caches; the new code reads `v: 1` records (it knows v1 and v2). Server accepts v1 and v2.

**8. A storefront order and an offline sale for the same member.**
10:00 member Ana orders online for pickup. 10:30 she buys a coffee at the counter while the shop's internet is down; Phone A scans her QR (A-9). The stamp rule is 1 per day. 10:45 her online order is completed → she gets the day's stamp. 14:00 Phone A sends A-9. The period is judged at the sale time (10:30, same day), and the day's one stamp is already used, so A-9 is saved without a stamp and shows "Stamp limit reached for that day". Whichever order reaches the server first takes the day's stamp, exactly as two online orders would today. UI on Ana's phone: one stamp, never two.

**9. The shop pauses, or the plan lapses, while Phone A is offline.**
Shop pause (busy or closed): no effect on owner walk-ins (as today). Plan lapses Tue 00:00 while A is offline: A keeps selling (it can't know). Wed sync: sales accepted with `plan_paused` (decision 15A); the pack refresh tells A the plan is paused, so A stops offline selling and New order online is blocked with "Your plan is paused. Pay in Plan to keep taking orders."

**10. The owner deletes (removes) a member attached to an unsent sale.**
Phone A sells to member Ben offline (A-20). Meanwhile on Phone B the owner removes Ben (T117 Q13 anonymises). Phone A syncs: member not found → order saved as a walk-in without a member, no stamp, flag `member_removed`. UI: the order shows the note; Ben is not recreated.

---

## 10.3 Other areas

**Printing offline.** `print-ticket.tsx:207` calls `window.print()`, which works with no internet. Today the customer slip waits for the receipt QR, which needs the server's `token` (`receiptLink(slug, token)`), so an offline slip prints without the QR and says "Offline sale A-12 · Not a receipt · Ask for your receipt link later". The kitchen or owner ticket prints as normal with the label. Paper width is per phone (`ticket-paper-card.tsx`, T131) and is already stored locally. Save ticket picture (T170) works offline if the shop logo is cached; if not, it draws without the logo. Native later: Capacitor and Expo can print ESC/POS straight to Bluetooth printers, and a desktop app to USB printers (see `native-apps.md` §2 and B-full M18); the slip layout stays one shared component.

**Receipt legality in the Philippines (founder question, decision 19).** From search results only (not read on bir.gov.ph, which is blocked here): RR 7-2024 (Ease of Paying Taxes Act rules) makes the **sales invoice** the primary sales document and other slips supplementary; POS and cash register machines used as the sales record need BIR accreditation and a Permit to Use (older RMC 68-2015; RR 6-2022 removed the 5-year PTU validity; a 2025 circular was also mentioned). Our slips already say "Not a receipt" (T170). The open question for an accountant: if a shop uses our order list as its sales record, does that make us a "sales machine" needing accreditation? Not blocking v1, because v1 changes nothing about what the slip claims.

**Menu photos offline.** The dashboard worker caches no images today. Plan (T179): `CacheFirst` for shop images, 150 entries, 30 days (copying the storefront's rule), filled as the owner uses New order online; offline, a missing photo shows the item's initials. We don't precache all photos (storage on cheap Android phones).

**A flood of storefront orders after the outage.** The shop's internet being down doesn't stop customers ordering on their own data. Those orders reach the server; the owner's phone just can't see them. On reconnect: the order list refreshes (15 s polling, T147); a banner "6 new orders came in while you were offline" opens Orders filtered to them; order alerts that were queued by the push service arrive (TTL up to 24 h). MVP B idea, not v1: mark the shop Busy automatically when no owner device has been seen for 10 minutes.

**Shop or account deletion with unsent sales.** Before Super Admin closes a shop or an owner deletes their account, the screen shows any device with unsent sales from its last heartbeat ("Phone A had 3 unsent sales at 2:10 PM"). After deletion the API answers Not found (hard rule 12); the phone keeps the sales in `needs_check` and offers Save a copy (a JSON or CSV file, made on the phone, works offline).

**Observability and the Super Admin view.** Counters in 8.6. Super Admin › "Offline devices" (T182): one row per armed device across shops, sorted by oldest unsent sale: shop, label, last seen, unsent, oldest unsent, needs-check, quarantined, storage saved for good (yes/no), app build. Red when oldest unsent is over 24 h or last seen over 72 h with sales unsent. No customer data.

---

## 10.4 Native apps

In its own file: [`native-apps.md`](native-apps.md) (order of options and costs, shareable code and ports, monorepo fit, native login, native push, offline on native, updates, desktop, and the day-1 rules D1–D9 that T176 onward must follow).

---

## 10.6 Automated scenario testing (plan only)

### 10.6.1 Scenario runner

Where: `apps/api/test/offline-scenarios/` (Vitest, Node), run by the existing "API integration tests" CI job, which already starts a local Supabase.

```mermaid
flowchart LR
  subgraph Runner[One Vitest process]
    D1[Device A: engine + own fake-indexeddb IDBFactory + own DeviceIdentity + own Clock]
    D2[Device B: same, separate stores]
    D3[Device C ...]
    F1[Fault injector A]
    F2[Fault injector B]
    D1 --> F1
    D2 --> F2
    SC[Scenario script: steps + expected results]
    SC --> D1
    SC --> D2
    SC --> OWN[Owner actions over the real API: change price, archive item, remove member, pause plan, revoke device]
  end
  F1 --> API[Real NestJS app on a random port, ServerClock overridden]
  F2 --> API
  OWN --> API
  API --> DB[(Local Supabase test DB: food shop, retail shop, members)]
```

- **Devices.** Each simulated device is a real `packages/data/src/offline` engine with its own `new IDBFactory()` from `fake-indexeddb` (separate databases), its own random device id, its own session (bearer token from `test/integration/support.ts`, the same way today's API tests log in), and its own `Clock`.
- **Controllable clock.** Device clocks are injected through the `Clock` port (no global fake timers, because the API runs in the same process). The API's offline code reads time through an injectable `ServerClock` provider (default `new Date()`), overridden in the runner, so a scenario can jump to 23:59, past midnight, or 3 days ahead. SQL time is passed as a parameter, never `now()`, in the offline path. A "wrong device time" step sets one device's clock 2 days ahead or 1 hour behind.
- **Fault injector.** Each device's `fetch` goes through an injector with modes: `offline` (throws like a dropped connection), `timeout` (never answers until aborted), `drop_after_save` (forwards to the API, waits for its answer, then throws), `error_5xx` (answers 503 without forwarding), `slow:<ms>`, `rate_limited` (429 with `Retry-After`). Modes can change per step.
- **Seeds.** The existing demo seed for a food shop (Kanto Smash) and a retail shop (Tala Apparel), plus 3 members each, one item with a daily limit, a stamp card with a 1-per-day cap. Mid-test changes use the real owner API.
- **One test per 10.2 timeline:** `scenario-01-two-devices.test.ts` … `scenario-10-member-removed.test.ts`. Each ends by checking the database directly (orders by `client_key`, lines, stamp entries, counters, flags) and each device's outbox state.

### 10.6.2 Invariant (property) tests

Model-based tests with `fast-check` `fc.commands`: random sequences of **Sell**, **GoOffline**, **GoOnline**, **Reload** (throw away the engine, rebuild it from the same IndexedDB), **CrashMidWrite** (abort the IndexedDB transaction), **DuplicateSend** (send a saved record again directly), **RunSync**, **ChangePrice**, **ArchiveItem**, **Logout** (must be refused while unsent), **SwitchShopLogin**, **AdvanceClock** (including over midnight). After each sequence: go online, drain, then check:

| Invariant     | Check                                                                                                 |
| ------------- | ----------------------------------------------------------------------------------------------------- |
| Exactly once  | For every committed sale, exactly one order with its `client_key`                                     |
| None lost     | Every sale whose `add()` resolved is on the server; every sale whose `add()` rejected is not          |
| Stamps once   | At most one `earned` stamp entry per order; per-member total equals the model's                       |
| Money adds up | Integer centavos; `sum(lines) − discount = total` on the order; order total equals the device's total |
| No cross-shop | Every order of shop A came from a device armed for shop A                                             |
| Numbers       | Order numbers per shop-day are 1…N with no gaps or repeats                                            |

Two levels:

1. **Fast (every push):** the engine against an in-memory fake server that applies the same idempotency rule; 100 runs, about 15 s.
2. **Full stack (nightly):** the runner from 10.6.1 against the real API; 300 runs, about 10 min.

Tool comparison (founder yes per rule 10):

| Tool                             | Version                                                  | Released   | Licence | For                                                                                                   | Against                                                             |
| -------------------------------- | -------------------------------------------------------- | ---------- | ------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `fast-check`                     | 4.11.0 (newer 4.11.1, 5.0.0, 5.0.1 are under 7 days old) | 2026-11-21 | MIT     | Model-based commands, shrinking to the smallest failing sequence, replay by seed, works inside Vitest | Learning curve                                                      |
| Hand-written seeded random loops | n/a                                                      | n/a        | n/a     | No package                                                                                            | No shrinking: a failure is a 200-step sequence that is hard to read |

Recommendation: `fast-check` 4.11.0 as a devDependency of `packages/data` and `apps/api` (decision 20).

### 10.6.3 Load and burst

Script: `apps/api/test/offline-scenarios/burst.test.ts` (Node, not k6, because the device logic is our TypeScript engine). 3 devices each queue 200 sales offline (mixed food and retail items, 30% with members), then all go online at once.

Measure and pass bar (local DB in CI):

| Measure                   | How                                                    | Pass                                             |
| ------------------------- | ------------------------------------------------------ | ------------------------------------------------ |
| Time to drain all 600     | Runner timestamps                                      | Under 60 s                                       |
| Upload time p50 / p95     | Per request                                            | p95 under 400 ms                                 |
| `next_order_no` lock wait | Sample `pg_stat_activity` wait events during the burst | No wait over 200 ms                              |
| Duplicates                | Orders per `client_key`                                | 0                                                |
| Numbers                   | Per shop-day                                           | Gap-free                                         |
| Rate limit                | 429 count                                              | Handled with `Retry-After`, all sales still sent |

A single run on staging by hand before the pilot (staging API is in test mode, `APP_ENV=staging`).

### 10.6.4 CI wiring

| When                                                                         | Job                                                | What                                             | Time added   |
| ---------------------------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------ | ------------ |
| Every push and PR (`check.yml`)                                              | check (existing)                                   | Unit U1–U14, contract K1–K2, fast property tests | about +40 s  |
| Every push and PR                                                            | API integration tests (existing)                   | A1–A18 + the 10 scenario files                   | about +3 min |
| Every push and PR                                                            | New "Dashboard offline e2e" (Playwright)           | E1–E8                                            | about +4 min |
| Nightly 2:00 AM Manila (new `offline-nightly.yml`, like `restore-drill.yml`) | Full-stack property tests (300 runs) + burst 3×200 | about 15 min                                     |

Failures: the job fails red; the fast-check seed and shrunk sequence, the scenario log and the database dump of the failing shop are uploaded as artifacts; the nightly job opens (or comments on) one GitHub issue "Offline nightly failed" with the seed, so the next run can replay it. GitHub's failed-run email also goes out.

### 10.6.5 What can't be automated (by-hand checklist)

Do on a cheap Android phone (Chrome, installed app) and an iPhone (Home Screen app), on staging, before the pilot and after any change to the worker or storage code:

1. Arm the device; note whether "Saved for good" says Yes.
2. Airplane mode; sell 10 (mix of member and walk-in).
3. Force-close the app, reopen, check the 10 are listed.
4. Turn the phone off and on; reopen in airplane mode; check the 10.
5. Print one slip (Android: RawBT; iPhone: Save ticket picture) and check the wording.
6. Leave the iPhone untouched for 3 days with 2 unsent sales; reopen; check they are still there.
7. Turn airplane mode off; check all sales turn into order numbers within 1 minute and stamps appear on the member's phone.
8. Try to log out with 1 unsent sale; check the dialog.
9. Fill the phone's storage (large video) and try a sale; check the words.
10. Deploy a new build while sales are queued; reconnect; check they send and the new version loads.
11. Check order alerts (push) still arrive after the worker update.
12. Receive real push alerts for storefront orders made during the outage.

---

## 10.5 Self-check

Every numbered item in 5.2, 10.1, 10.2 and 10.3, and every test, mapped to where it is handled and what proves it. Paths are where the code will go (planned), except where a line number is given (today's code).

Short paths: **eng** `packages/data/src/offline/engine/`, **web** `packages/data/src/offline/web/`, **core** `packages/core/src/schemas/offline-sales.ts` and `rules/offline-sale.ts`, **svc** `apps/api/src/orders/offline-sales.service.ts`, **dev** `apps/api/src/offline/offline-devices.service.ts`, **mig** the T177 migration, **ui** `apps/dashboard/src/features/orders/new-order/` and `features/settings/devices/`, **sw** `apps/dashboard/src/sw/push-sw.ts`.

### 10.5.1 Items

| Item                                      | Layer and file                                                        | Test                                              | Open question                                                                    |
| ----------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------- |
| 5.2 #1 Storage evicted                    | C: web `arming.ts` (`persist()`), heartbeat                           | By hand 1, 6; U13                                 | Does iOS 26/27 still exempt Home Screen apps from the 7-day rule? (search only)  |
| 5.2 #2 Storage full                       | C: web `idb-outbox.ts`                                                | U4; by hand 9                                     | none                                                                             |
| 5.2 #3 Safari 7-day deletion              | C: ui arming (installed required on iPhone)                           | By hand 6                                         | Same as #1                                                                       |
| 5.2 #4 iOS "server lost"                  | C: web `idb-outbox.ts` reopen once                                    | U5                                                | WebKit fixed the cause (bug 309386) but not which Safari has it; keep the reopen |
| 5.2 #5 IndexedDB unavailable              | C: web arming check                                                   | U13                                               | none                                                                             |
| 5.2 #6 Crash mid-write                    | C: web `idb-outbox.ts` (commit before success)                        | U1; property CrashMidWrite                        | none                                                                             |
| 5.2 #7 Damaged record                     | C: web quarantine store                                               | U2                                                | none                                                                             |
| 5.2 #8 Site data cleared, app deleted     | P: guide; C: warnings; A: heartbeat                                   | By hand                                           | Can't be prevented in code                                                       |
| 5.2 #9 Wrong device clock                 | A: svc time window (10.1 S3)                                          | A15; scenario runner clock step                   | none                                                                             |
| 5.2 #10 Phone lost                        | A: dev heartbeat; T182 view                                           | Scenario 3                                        | none                                                                             |
| 5.2 #11 Battery dies                      | as #6                                                                 | U1; by hand 4                                     | none                                                                             |
| 5.2 #12 App update with queue             | C: core `v`, web upgrade; S: sw waits                                 | U9; E6; scenario 7                                | none                                                                             |
| 5.2 #13 `onLine` lies                     | C: eng connectivity                                                   | E1 variant with `page.route` abort                | none                                                                             |
| 5.2 #14 Request hangs                     | C: eng 8 s deadline                                                   | U7                                                | none                                                                             |
| 5.2 #15 Answer lost after save            | A: `owner-orders.service.ts:515-525` lock + unique; svc replay        | E2; A1; property DuplicateSend                    | none                                                                             |
| 5.2 #16 Flaky network                     | C: eng serial oldest-first                                            | U6; property                                      | none                                                                             |
| 5.2 #17 5xx / outage                      | C: eng backoff                                                        | U6, U7                                            | none                                                                             |
| 5.2 #18 429                               | A: `@Throttle`; C: `Retry-After`                                      | A17; U6; burst                                    | Final per-device limit number                                                    |
| 5.2 #19 Login expired                     | C: eng 401 keeps queue                                                | U6, U11                                           | none                                                                             |
| 5.2 #20 Logout with unsent                | C: ui logout guard                                                    | E4; by hand 8                                     | none                                                                             |
| 5.2 #21 Other shop or user logs in        | C: web db per shop+user; A: svc shopId check                          | A12; scenario 6                                   | none                                                                             |
| 5.2 #22 Device turned off                 | A: dev revoke; svc refuse                                             | A11                                               | none                                                                             |
| 5.2 #23 Help mode                         | A: `@NotInHelp()` (`auth/decorators.ts:20`)                           | A13                                               | none                                                                             |
| 5.2 #24 Price changed                     | A: svc tags (10.1 S1)                                                 | A4; scenario 2                                    | Decision 3, 4                                                                    |
| 5.2 #25 Item hidden or deleted            | A: svc flag; `catalog.service.ts:150-168` archive                     | A6; scenario 2                                    | Decision 13                                                                      |
| 5.2 #26 Sold out, daily limit             | A: svc `takeDailyCounts(..., true)` (`order-book.ts:124`)             | A6                                                | none                                                                             |
| 5.2 #27 Size or add-on removed            | A: svc null ids + flag                                                | A6                                                | none                                                                             |
| 5.2 #28 Shop closed, paused, busy         | A: unchanged (`owner-orders.service.ts:896-898`)                      | existing owner-orders tests                       | none                                                                             |
| 5.2 #29 Plan paused                       | A: svc flag; `createOwnerOrder` check (T176)                          | A10; scenario 9                                   | Decision 15                                                                      |
| 5.2 #30 Member removed                    | A: svc                                                                | A9; scenario 10                                   | none                                                                             |
| 5.2 #31 Stamp twice, wrong period         | D: unique earned index; A: `stamp-ledger.ts:102` by sale time         | A1, A8; scenario 8                                | Decision 7                                                                       |
| 5.2 #32 Prize twice                       | C: ui hides prizes offline; A: svc refuses `useReward`                | A14                                               | Decision 2                                                                       |
| 5.2 #33 Midnight                          | A: svc `nextOrderNo(saleDay)` (`order-book.ts:110`)                   | A7; scenario 5                                    | Decision 6                                                                       |
| 5.2 #34 Same sale twice at once           | A: advisory lock; C: Web Locks                                        | A2; E3; scenario 4                                | none                                                                             |
| 5.2 #35 Counter lock contention           | D: `order_counters` row lock                                          | Burst 10.6.3                                      | Real numbers only after T181                                                     |
| 5.2 #36 Old app build                     | A: svc accepts current + previous `v`                                 | K2                                                | none                                                                             |
| 5.2 #37 Staff rings it twice              | C: ui Saved state and recent list                                     | By hand (usability)                               | Needs a real cashier to watch                                                    |
| 5.2 #38 Nobody notices unsent             | C: ui chip, banner, Home row; A: T182 view                            | E1, E8                                            | none                                                                             |
| 5.2 #39 Receipt link offline              | C: ui offline slip                                                    | E8                                                | none                                                                             |
| 5.2 #40 Storefront orders during outage   | C: ui reconnect banner                                                | E-test in T180                                    | none                                                                             |
| 10.1 S1 Real prices only                  | A: svc + dev HMAC tags                                                | A4, A5                                            | Decision 4                                                                       |
| 10.1 S2 Mismatch flagged                  | A: svc                                                                | A5                                                | none                                                                             |
| 10.1 S3 Time window                       | A: svc                                                                | A15                                               | Window margins (5 min) to tune in the pilot                                      |
| 10.1 S4 Caps                              | C: ui; A: svc                                                         | A16                                               | Decision 9                                                                       |
| 10.1 S5 Device id and revoke              | A: dev; mig `offline_devices`                                         | A11                                               | none                                                                             |
| 10.2 #1 Two devices, 2 days               | all                                                                   | `scenario-01`                                     | Expo phone simulated as a second engine                                          |
| 10.2 #2 Menu changes                      | A: svc                                                                | `scenario-02`                                     | none                                                                             |
| 10.2 #3 Device never returns              | A: dev heartbeat; T182                                                | `scenario-03`                                     | none                                                                             |
| 10.2 #4 Same sale twice at once           | A + C                                                                 | `scenario-04`                                     | none                                                                             |
| 10.2 #5 Midnight                          | A: svc                                                                | `scenario-05`                                     | none                                                                             |
| 10.2 #6 Logout or other shop              | C + A                                                                 | `scenario-06`; E4                                 | none                                                                             |
| 10.2 #7 Update with queue                 | C + S                                                                 | `scenario-07` (engine reload with v1 records); E6 | none                                                                             |
| 10.2 #8 Storefront + offline, same member | A: stamp ledger                                                       | `scenario-08`                                     | none                                                                             |
| 10.2 #9 Pause or plan lapse               | A                                                                     | `scenario-09`                                     | Decision 15                                                                      |
| 10.2 #10 Member removed                   | A                                                                     | `scenario-10`                                     | none                                                                             |
| 10.3 Printing offline                     | C: `apps/dashboard/src/app/orders/print-ticket.tsx:207`, offline slip | E8; by hand 5                                     | Native ESC/POS later                                                             |
| 10.3 Receipt legality                     | P: decision 19                                                        | none                                              | Accountant answer                                                                |
| 10.3 Menu photos                          | S: runtime cache                                                      | By hand                                           | Cache size on cheap phones                                                       |
| 10.3 Storefront flood                     | C: ui banner                                                          | E-test in T180                                    | Auto-busy is MVP B                                                               |
| 10.3 Deletion with unsent                 | A: dev heartbeat; C: Save a copy                                      | API test in T182                                  | none                                                                             |
| 10.3 Observability and Super Admin view   | A: pino counters; T182                                                | T182 checks                                       | none                                                                             |

### 10.5.2 Tests

| Test                        | Proves items          | File (planned)                                                                                                      | Open question                                                                   |
| --------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| U1 commit before success    | 5.2 #6, #11           | `packages/data/src/offline/web/idb-outbox.test.ts`                                                                  | none                                                                            |
| U2 quarantine               | #7                    | same                                                                                                                | none                                                                            |
| U3 order and seq            | #16                   | same                                                                                                                | none                                                                            |
| U4 quota                    | #2                    | same                                                                                                                | none                                                                            |
| U5 server lost              | #4                    | same                                                                                                                | Can fake-indexeddb imitate it? (planned: a wrapper that throws)                 |
| U6 sender outcomes          | #16–#19               | `engine/sender.test.ts`                                                                                             | none                                                                            |
| U7 deadline and backoff     | #14, #17              | same                                                                                                                | none                                                                            |
| U8 one sender               | #34                   | `web/sender-lock.test.ts`                                                                                           | none                                                                            |
| U9 versions                 | #12, #36              | `engine/versions.test.ts`                                                                                           | none                                                                            |
| U10 offline pricing = quote | #24                   | `packages/core/src/rules/offline-sale.test.ts`                                                                      | none                                                                            |
| U11 session copy            | #19, W6               | `engine/session.test.ts`                                                                                            | none                                                                            |
| U12 payload hash            | #15, 10.1             | `engine/hash.test.ts`                                                                                               | none                                                                            |
| U13 arming checks           | #1, #3, #5            | `web/arming.test.ts`                                                                                                | none                                                                            |
| U14 pruning                 | #7, #12               | `idb-outbox.test.ts`                                                                                                | none                                                                            |
| K1 mock = API shapes        | rule 3                | `packages/data/src/offline/contract.test.ts`                                                                        | none                                                                            |
| K2 v1 + v2 accepted         | #36                   | `apps/api/test/integration/offline-sales.test.ts`                                                                   | none                                                                            |
| A1–A18                      | see 8.3               | `apps/api/test/integration/offline-sales.test.ts`, `launch-guards.test.ts`, `supabase/tests/offline_sales.test.sql` | none                                                                            |
| E1–E8                       | see 8.4               | `apps/dashboard/e2e/offline-*.spec.ts`                                                                              | A dashboard Playwright job doesn't exist yet; T180 adds it                      |
| Scenario runner, 10 files   | 10.2 #1–#10           | `apps/api/test/offline-scenarios/scenario-*.test.ts`                                                                | none                                                                            |
| Property tests (fast)       | 10.6.2 invariants     | `packages/data/src/offline/engine/model.property.test.ts`                                                           | Decision 20                                                                     |
| Property tests (full stack) | same                  | `apps/api/test/offline-scenarios/model.property.test.ts`                                                            | Decision 20                                                                     |
| Burst 3×200                 | #35, #18              | `apps/api/test/offline-scenarios/burst.test.ts`                                                                     | Pass bars are first guesses                                                     |
| Nightly job                 | all above             | `.github/workflows/offline-nightly.yml`                                                                             | none                                                                            |
| By-hand checklist           | #1, #3, #8, #37, 10.3 | 10.6.5                                                                                                              | Needs a real Android phone (the founder has none: borrow one from a pilot shop) |

### 10.5.3 What could not be verified, and why

1. **Shopify POS offline page**: help.shopify.com is blocked from this environment; facts come from search summaries.
2. **Stripe and RFC 9562**: opened after the blocked sites were allowed. Stripe's page states no v2 key lifetime, so that claim was dropped.
3. **WebKit bugs 273827 and 277615**: opened after the sites were allowed; the Safari version carrying the 309386 fix is not stated.
4. **WebKit blog 10218** (Home Screen apps and the 7-day rule): search summary only, from 2020; not confirmed for iOS 26 or 27. By-hand step 6 checks it on a real iPhone.
5. **Dexie best-practices page and the Serwist docs site**: hosts blocked; Serwist's `NavigationRoute` and precache options were read from the 9.5.15 npm package's type files, not the docs.
6. **BIR rules (RR 7-2024, RMC 68-2015, RR 6-2022, a 2025 circular)**: bir.gov.ph blocked; search summaries disagree on some dates. Needs an accountant.
7. **Toast and Loyverse**: read in the cloud browser; exact article paths were not recorded, so the links point to the help sites by article title.
8. **Sync engines (PowerSync, RxDB, ElectricSQL, Replicache/Zero)**: their current docs were not re-opened; rejected on our own hard rule 13, which doesn't depend on their details.
9. **Bundle sizes** are from a small esbuild test, not our real dashboard build; T176 measures the real number.
10. **Lock wait, drain time and the burst pass bars** are estimates until T181 runs them.
11. **Android behaviour** (persist grant, eviction, RawBT printing) can't be tested here and the founder has no Android phone.
12. **Native-app facts** have their own list in [`native-apps.md`](native-apps.md) section 10.
