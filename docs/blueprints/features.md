# Feature blueprint (MVP A)

Every MVP A page and feature, where it lives, the decisions behind it and its status (decision T104). Routes come from `apps/dashboard/src/features/kit/route-catalog.ts`; methods from `api.md`; scope from `A-mvp.md`, which wins if they differ.

**Status words (T102).** UI approved = built and approved on sample data. Done = works on the dev database through NestJS. Since 2026-11-29 every area reads the NestJS API (`API_AREAS`), and a live build refuses sample data, so every row is Done (checked on `main` @ 900b366, 2026-12-14, T164). Launch acceptance on real phones is tracked in `PROGRESS.md` 5.2.

## 1. Storefront (customers, `<slug>.webserbisyo.com`, backup `shop.webserbisyo.com/<slug>`, T105)

| Page or feature         | Route                          | What it does                                                                                                                         | Decisions           | UI approved      | Done |
| ----------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------- | ---------------- | ---- |
| Opening screen          | first load                     | Shop splash that waits for the page (3 s cap)                                                                                        | T94                 | Yes              | Yes  |
| Shop home               | `/`                            | Banners, announcement, open state, area pill, best items                                                                             | R14, N30, T79       | Yes              | Yes  |
| Menu                    | `/menu`                        | Search, category chips, item cards, Sold out today                                                                                   | T48, N26            | Yes              | Yes  |
| Item sheet              | on Menu                        | Variants, add-ons, note, quantity, Add                                                                                               | T46                 | Yes              | Yes  |
| Basket                  | from the dock                  | Lines, member stamp line, Checkout                                                                                                   | R1, R5              | Yes              | Yes  |
| Checkout                | `/checkout`                    | Order type, time, delivery zone and pin, who, pay method; fresh price check before Place order                                       | N1, N2, T48, T81    | Yes              | Yes  |
| Receipt and live status | `/o/[token]`                   | Order number, steps timeline, order chat, proof upload (3 photos), Change time                                                       | R48, T86, T87       | Yes              | Yes  |
| My orders               | `/orders`                      | Past and current orders on this phone                                                                                                |                     | Yes              | Yes  |
| Join                    | `/join`                        | 6-digit email code, 1 welcome stamp, install card                                                                                    | D2, N5              | Yes              | Yes  |
| Rewards                 | `/rewards`                     | Stamp card, stamp history with reasons, reward and prizes                                                                            | stamp decisions     | Yes              | Yes  |
| Account                 | `/account`                     | Member details, face, sign out                                                                                                       | T93, T95            | Yes              | Yes  |
| Shop news (push)        | Join, `/o/[token]`, `/account` | Unticked news box on Join and under Notify me; Account › Notifications and News from the shop (30 days); Stop news toast from a push | T106                | Yes (T145, T155) | Yes  |
| Privacy                 | `/privacy`                     | Plain English with a Filipino summary                                                                                                | A-mvp section 5 (8) | Yes              | Yes  |
| Not found               | any other path                 | Also shown for another shop's anything                                                                                               | rule 12             | Yes              | Yes  |
| Install and offline     | whole app                      | Serwist: saved copy opens at once, offline page                                                                                      | T6, T13             | Yes              | Yes  |
| Owner preview           | `/preview`                     | The Editor's live preview                                                                                                            | T72 to T76          | Yes              | Yes  |

## 2. Dashboard (owners, `app.webserbisyo.com`)

| Page or feature               | Route                                                                                            | What it does                                                                                                                                       | Decisions                  | UI approved      | Done |
| ----------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ---------------- | ---- |
| Sign in                       | `/login`                                                                                         | One error for every failed login                                                                                                                   | rule 12                    | Yes              | Yes  |
| Home                          | `/`                                                                                              | Today vs a usual day, Needs you, Sales (Paid, To check, Not paid yet) with money rings, best sellers, any period, busy hours                       | T69 to T71, T83, T84       | Yes              | Yes  |
| Orders                        | `/orders`                                                                                        | Board and List, order panel with chat, Change time, Recall, print ticket                                                                           | T54 to T56, T95            | Yes              | Yes  |
| Calendar                      | in Orders                                                                                        | Booked orders by month, week and day                                                                                                               | T85, T86, T93              | Yes              | Yes  |
| Menu or Products              | `/catalog`, `/catalog/new`, `/catalog/$itemId`                                                   | Items list and grid, item editor, Sold out today, daily limit, notice days                                                                         | T41, T46, T48              | Yes              | Yes  |
| Categories, Add-ons, Variants | `/catalog/categories`, `/catalog/add-ons`, `/catalog/variants`                                   | Shared groups across items                                                                                                                         | T46                        | Yes              | Yes  |
| Members                       | `/members`, `/members/$customerId`, `/m/$code`                                                   | Stat cards, member list, counter stamp with Undo, use reward, faces                                                                                | T58 to T63, T95            | Yes              | Yes  |
| Stamp card                    | `/members/stamp-card`                                                                            | Stamp rules, reward, limited prizes with pause                                                                                                     | stamp decisions            | Yes              | Yes  |
| Claims                        | `/members/claims`                                                                                | Prizes claimed and to hand over                                                                                                                    | T60 to T63                 | Yes              | Yes  |
| News (push)                   | `/members/news`, `/members/news/new`, `/members/news/$newsId`                                    | Write, schedule and send news to phones; limits and quiet hours; results; two automatic pushes; entry points from Members, Menu, Home and Settings | T106                       | Yes (T145, T155) | Yes  |
| Editor                        | `/editor`                                                                                        | Look, style, fonts, banners, announcement, About, opening screen; autosave, Undo 50 steps, Draft and Publish                                       | T72 to T76, T79, T94, T103 | Yes              | Yes  |
| Settings                      | `/settings` and Shop, Hours, Ordering, Delivery, Payments, Account, Notifications, Plan, Storage | Shop facts, hours, order types and days ahead, zones and fees, pay methods and banks, plan and file manager                                        | T64 to T68, T93            | Yes              | Yes  |
| Go live card and Billing chat | Home and Plan                                                                                    | Ask to go live; one Messenger-style chat with Smart App PH (photos with an optional reference, T107)                                               | T89, T91, T107             | Yes              | Yes  |
| New-order email               | behind the scenes                                                                                | Push to the owner for each new order and payment photo (T139, T153); order emails come with Pro                                                    | N9, N10                    | Yes (push, T139) | Yes  |

T54 removed the separate Kitchen view; the Orders Board covers it.

## 3. Sign-up and Super Admin (the founder)

| Page or feature | Route             | What it does                                                                      | Decisions      | UI approved | Done |
| --------------- | ----------------- | --------------------------------------------------------------------------------- | -------------- | ----------- | ---- |
| Sign-up         | `/signup`         | Sells on the left with the tour phone, 3 steps on the right, Meta Pixel           | T89, T90, T108 | Yes         | Yes  |
| Admin home      | `/admin`          | Today: shops waiting, payments to check                                           | T88            | Yes         | Yes  |
| Shops           | `/admin/shops`    | Chips, search, side panel, leads, create a shop, help mode (Open as owner 60 min) | T88, T91       | Yes         | Yes  |
| Payments        | `/admin/payments` | Plan payments to check, CSV                                                       | T88, T92       | Yes         | Yes  |
| Tracking        | `/admin/tracking` | Sending switch, test mode, retry, by-ad table, event list                         | T90            | Yes         | Yes  |
| Setup           | `/admin/setup`    | Price, trial days, payment accounts, Messenger link                               | T88, T92       | Yes         | Yes  |

## 4. Behind the scenes (NestJS jobs, D5, `database.md` section 6)

| Job                                                                                               | How often    | Status    |
| ------------------------------------------------------------------------------------------------- | ------------ | --------- |
| Expire unpaid GCash, Maya and bank orders past pay-by (30 min); give back stamps and prize counts | Every minute | Not built |
| Send emails and Meta events from the outbox, with retry                                           | Every minute | Not built |
| Remove uploads not confirmed within an hour                                                       | Every hour   | Not built |
| Delete payment proof photos after 30 days (rows stay)                                             | Daily        | Not built |
| Drop sign-up leads that never converted after 180 days (D6)                                       | Daily        | Not built |
