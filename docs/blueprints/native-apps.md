# Blueprint: native apps (later) and what the PWA must do now

Status: **plan only, nothing built.** Written 2026-12-17 with [`offline-pos.md`](offline-pos.md) (its section 10.4). MVP B item M18 in `B-full.md` says "Capacitor build of the dashboard, Bluetooth printers". This file says how to get there without rewriting the offline New order work, and which rules that work must follow from day 1.

"Checked" means read today in official docs (raw docs from the Expo and Capacitor GitHub repositories, or the vendor page). "Known" means general knowledge not re-checked today; each one is listed in section 10.

---

## 1. Order of options and what each costs

| Step                   | What                                                                                                               | When                                                                                           | Cost                                                                                                                                                               | Build path                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| 1. PWA (now)           | Dashboard installed from the browser; offline New order (T176–T183)                                                | MVP A and the offline pilot                                                                    | ₱0                                                                                                                                                                 | Vercel, as today                                                                               |
| 2. Capacitor           | The same Vite dashboard inside a native shell, with native plugins for SQLite storage, Bluetooth printing and push | When a shop needs Bluetooth ESC/POS printing, or iPhone storage proves unreliable in the pilot | Apple Developer Program **US$99 a year** (checked: developer.apple.com membership page); Google Play **US$25 once** (search result for Google's Play Console help) | Android: Linux CI. iOS: a cloud Mac (GitHub Actions macOS runner, or a paid build service)     |
| 3. Expo / React Native | New native screens for staff (cashier, kitchen), reusing `packages/core` and most of `packages/data`               | Only if Capacitor's web view is too slow on cheap phones or staff apps need native screens     | Same store fees; EAS Build has a free plan with a monthly build allowance and paid plans (amounts not checked today)                                               | EAS Build cloud: Android on Linux runners, iOS on Expo's macOS cloud (checked: EAS Build docs) |

**The founder's MacBook Air 2017 can't build iPhone apps.** That model's last macOS is 12 Monterey (known), and the newest Xcode for Monterey is far older than what Apple accepts: uploads must be built with Xcode 26 or later and the iOS 26 SDK since 2026-04-28, and App Store Connect already accepts Xcode 27.3 (search results for Apple's developer news, 2026-12-14). So every iOS build must run in the cloud: EAS Build for Expo, or a macOS CI runner for Capacitor. Our repo is public, so GitHub's standard hosted runners (macOS included) cost nothing for it (known; re-check before relying on it). An Apple Developer account is still needed to sign and upload, whichever cloud builds it.

**Recommendation:** stay on the PWA through the offline pilot. Move to Capacitor (step 2) only for a measured need (printing or storage loss). Keep Expo (step 3) for MVP B staff apps.

---

## 2. Which code can be shared

### 2.1 Package by package

| Package          | Shareable with native?                                                     | Why                                                                                                                  |
| ---------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `packages/core`  | **Yes, all of it**                                                         | Zod, rules, words, money; a scan for browser-only APIs found none (only words like "location" in text)               |
| `packages/data`  | **Mostly**                                                                 | Adapters and TanStack Query hooks work in React Native; the browser-only files below need a port                     |
| `packages/ui`    | **No (web only)**                                                          | DOM components, Tailwind CSS in `globals.css`, shadcn / Base UI. Capacitor can use it (it is a web view); Expo can't |
| `apps/dashboard` | Capacitor: **yes** (same build). Expo: **no** (screens rewritten natively) |                                                                                                                      |

### 2.2 Browser-only code in `packages/data` today (scan of `main` @ 5d8fa66)

| File                                                        | Browser-only API                                          | Port it moves behind                   |
| ----------------------------------------------------------- | --------------------------------------------------------- | -------------------------------------- |
| `src/device-storage.ts`                                     | `localStorage`, `window` `storage` event                  | `DeviceStorage`                        |
| `src/compress-image.ts` (lines 69, 134, 169, 230)           | `document.createElement('canvas')`                        | `ImageCompressor`                      |
| `src/prepare-image.ts`                                      | canvas, `Image`                                           | `ImageCompressor`                      |
| `src/proof-files.ts`                                        | `fetch` of blob URLs                                      | `ImageCompressor` / file port          |
| `src/hooks/storefront/device.ts` (275–289)                  | `navigator.onLine`, online/offline events                 | `Connectivity`                         |
| `src/hooks/live/index.ts`                                   | `navigator.serviceWorker`                                 | `PushChannel`                          |
| `src/adapters/api/storefront.ts` (41, 143, 170, 210)        | `navigator.serviceWorker`                                 | `PushChannel`                          |
| `src/hooks/storefront/provider.tsx`                         | `window.location`                                         | passed in as a prop                    |
| `src/api-client.ts`                                         | `credentials: 'include'` (cookies), `crypto.randomUUID()` | `getToken` (already a seam), `newId()` |
| `src/mocks/*` (news, scenario, owner-auth, settings, store) | `localStorage`, `sessionStorage`                          | `DeviceStorage` (mock builds only)     |

### 2.3 The ports

| Port                      | Web (PWA, Capacitor)                     | Native (Expo)                                                        | Capacitor note                                                                                                                                                                                           |
| ------------------------- | ---------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OutboxStore`             | IndexedDB via `idb`                      | `expo-sqlite`                                                        | Capacitor's storage guide says web-view localStorage and IndexedDB "must be considered transient" and recommends SQLite for important data (checked), so a Capacitor build should swap in a SQLite store |
| `SnapshotStore`           | IndexedDB                                | `expo-sqlite`                                                        | as above                                                                                                                                                                                                 |
| `Connectivity`            | request results + probe + `online` event | same + `@react-native-community/netinfo` + `AppState`                | `@capacitor/network`                                                                                                                                                                                     |
| `Clock`, `DeviceIdentity` | `Date`, `crypto.randomUUID()`            | `Date`, `expo-crypto`                                                | web                                                                                                                                                                                                      |
| `SenderLock`              | Web Locks                                | one process: plain mutex                                             | web                                                                                                                                                                                                      |
| `DeviceStorage`           | localStorage                             | `expo-secure-store` for secrets, SQLite or AsyncStorage for the rest | Preferences plugin                                                                                                                                                                                       |
| `ImageCompressor`         | canvas                                   | `expo-image-manipulator`                                             | canvas works                                                                                                                                                                                             |
| `PushChannel`             | Web Push (VAPID)                         | Expo push token                                                      | `@capacitor/push-notifications`                                                                                                                                                                          |
| `TokenStore`              | none (httpOnly cookies)                  | `expo-secure-store`                                                  | Keychain / Keystore plugin                                                                                                                                                                               |

---

## 3. Monorepo fit (Expo)

Checked in Expo's monorepo guide:

- **Metro:** from SDK 52 Expo configures Metro for monorepos automatically; no custom `metro.config.js` needed for workspaces.
- **pnpm:** from SDK 54 Expo supports isolated installs (pnpm's default); some React Native libraries still break, and the fix is `nodeLinker: hoisted` in `pnpm-workspace.yaml`. That setting is repo-wide, so it would change how every app installs and could hide missing dependencies that our strict installs catch today. Plan: try isolated first; only if a needed native library fails, test `hoisted` on a branch with the full `pnpm check` and all CI jobs.
- **Duplicate native packages:** a native module installed twice breaks builds; from SDK 55, autolinking module resolution is on by default in monorepos, which forces Metro to use the same copy that autolinking links.
- **React version:** each Expo SDK expects one React and React Native version. Our `catalog` pins `react` 19.3.0 for web. The Expo app should use a **named pnpm catalog** (for example `catalogs.native`) so web and native can move separately, while `packages/core` and `packages/data` keep React as a peer dependency.
- **TypeScript:** our packages are consumed through workspace imports; check that each package's `exports` resolve under Metro (Metro supports `package.json` `exports`; known) and that `tsconfig` paths are not needed at runtime.

---

## 4. Native login without weakening web cookies

Today (checked in code):

- `apps/api/src/auth/session.service.ts` `authenticate` already accepts `Authorization: Bearer` (comment: "tests, tools") or the cookies; an expired access cookie is refreshed on the way in with the refresh cookie.
- `apps/api/src/auth/session-cookies.ts`: httpOnly, `sameSite: lax`, refresh 30 days.
- `apps/api/src/auth/origin.guard.ts`: writes need `x-smartapp: 1`; the Origin is checked only when present, so a native client (no Origin) passes.
- `apps/api/src/auth/scope.interceptor.ts`: Idempotency-Key per `(user_id, key)`; help mode by `x-help-shop`.
- `packages/data/src/adapters/create.ts:44`: `const getToken = async () => null;` and every API adapter already adds `Authorization: Bearer` when `getToken()` returns a value.

Plan (a later task, not in T176–T183):

1. **Token mode only for native.** New routes `POST /auth/native/verify` (same email-code login as today) and `POST /auth/native/refresh` (rotating refresh token) return tokens **in the body**. They refuse any request that carries an `Origin` header (every browser sends one on POST), so a web page can't get tokens in its JavaScript. Web login and cookies don't change.
2. **Storage:** tokens in `expo-secure-store` (Keychain on iOS, Keystore-backed on Android). Checked: Android Keystore data doesn't survive an uninstall; iOS Keychain data can survive a reinstall (clear it on first run); values around 2,048 bytes or more may be refused on some iOS versions, so store the refresh token and keep the access token in memory.
3. **`session.service.ts`:** bearer path also handles refresh-token rotation and revocation (logout, Turn off device).
4. **`scope.interceptor.ts`:** no change; add a test that a bearer session gets the same shop scope, `@Can` checks and help-mode refusal.
5. **`origin.guard.ts`:** keep `x-smartapp: 1` required; add a test that "no Origin + header" passes and "foreign Origin" fails.
6. **Capacitor:** the app runs at `capacitor://localhost` (iOS) or `https://localhost` (Android), so our cookies for `api.webserbisyo.com` are third-party there. Checked in Capacitor's docs: its HTTP and cookie patching are off by default, Android sends web-view cookies through CapacitorHttp only with CapacitorCookies on, and iOS 14+ blocks third-party cookies unless the domain is in an app-bound list (up to 10). So Capacitor should also use token mode.

---

## 5. Native push

Today: Web Push only. `push_subscriptions` (`20261117140000_orders.sql:247`) has `endpoint`, `p256dh`, `auth`, `member_id`; `20261128100000_orders_push.sql` added `user_id` for owner phones with a CHECK that a row is an owner's or a customer's. `push_outbox` holds what to send.

Native options (checked: Expo push overview): Expo's push service talks to FCM (Android) and APNs (iOS) for us, with one token type; or send to FCM and APNs directly.

Plan (migration, founder yes, later): add `channel text not null default 'web' check (channel in ('web', 'expo', 'fcm', 'apns'))` and `token text`; make `p256dh` and `auth` nullable with a CHECK (`channel = 'web'` needs `endpoint`, `p256dh`, `auth`; other channels need `token`); unique per `(tenant_id, channel, endpoint or token)`. The push sender picks the transport by `channel`; `push_outbox` stays as it is, so every alert is still written once in the order's transaction.

---

## 6. Offline on native

| Need                    | Choice                                                        | Notes                                                                                                                                                                                                                                                                                   |
| ----------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Outbox and pack storage | `expo-sqlite`                                                 | Checked: transactions, WAL journal mode (`PRAGMA journal_mode = WAL`), works on Android, iOS, macOS; on web it needs WebAssembly and COOP/COEP headers (we won't use it on web). `op-sqlite` is faster but needs a development build and is not first-party; versions not checked today |
| Online state            | `@react-native-community/netinfo` + our probe                 | Checked: NetInfo is in Expo's SDK list. Same rule as the web: request results decide, NetInfo is a hint                                                                                                                                                                                 |
| When to send            | On save, on `AppState` becoming active, every 20 s while open |                                                                                                                                                                                                                                                                                         |
| Background sending      | **Don't rely on it**                                          | Checked: `expo-background-task` runs through Android WorkManager (at least 15 minutes apart) and iOS BGTaskScheduler (the system decides when, or never); not on simulators                                                                                                             |
| Schema changes          | `PRAGMA user_version` + the same `v` rule as the web          |                                                                                                                                                                                                                                                                                         |

The engine, record shapes, sender rules and server endpoint are the same as the PWA; only the adapters change.

---

## 7. EAS Update vs store builds, and keeping the outbox

Checked in Expo's EAS Update docs: JavaScript-only fixes can go out through EAS Update channels in minutes; runtime version policies make sure an update only reaches builds with compatible native code; any native change needs a new store build. The app can control when it checks and downloads (`checkForUpdateAsync`, `fetchUpdateAsync`).

Rules for queued sales:

1. The SQLite file lives in the app's own storage and is not touched by an update or a store upgrade.
2. Apply a downloaded update only when nothing is `sending` (the same rule as the web worker in `offline-pos.md` 6.5).
3. Every update must read every record `v` the previous one could write; the contract test (K2) runs before each `eas update`.
4. A bad update can be rolled back by republishing the previous one; the outbox is untouched.

---

## 8. Desktop: Tauri vs Electron

|                               | Tauri 2                                                                                   | Electron                   |
| ----------------------------- | ----------------------------------------------------------------------------------------- | -------------------------- |
| Engine                        | System web view (WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux) + Rust core | Bundled Chromium + Node.js |
| Download size                 | A few MB (known)                                                                          | 100 MB or more (known)     |
| Memory on a cheap counter PC  | Lower                                                                                     | Higher                     |
| Same browser everywhere       | No (differs by OS)                                                                        | Yes                        |
| USB / serial ESC/POS printers | Rust plugins                                                                              | Node packages              |
| Who uses it                   | n/a                                                                                       | WebNegosyo's desktop POS   |

Recommendation (to re-check when a shop actually asks for a PC app): **Tauri 2**, because most of our shops would run Windows (WebView2 is Chromium-based, so IndexedDB and Web Locks behave like Chrome), and a small download suits cheap PCs. Use the same SQLite outbox adapter idea for storage that must survive. Nothing in T176–T183 depends on this choice.

---

## 9. Day-1 rules for the PWA work (T176 onward)

| #   | Rule                                                                                                                                                                                                       | Enforced by                                                                                                              |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| D1  | Files in `packages/data/src/offline/engine/**` use no browser globals (`window`, `document`, `navigator`, `indexedDB`, `localStorage`, `sessionStorage`, `caches`, `self`, `BroadcastChannel`, `location`) | ESLint `no-restricted-globals` for that folder (never weakened, hard rule 4) + a fixture in `tooling/lint-walls.test.ts` |
| D2  | Every platform need goes through a port (section 2.3) passed in when the engine is created                                                                                                                 | Code review + the engine's unit tests run in plain Node                                                                  |
| D3  | No cookie-only assumptions: every new adapter takes `getToken` like the existing ones                                                                                                                      | Contract test K1 runs the adapters with a fake token                                                                     |
| D4  | Ids through `newId()`, hashes through a `hash()` port (web: `crypto.randomUUID`, `crypto.subtle`; native: `expo-crypto`)                                                                                   | D1 lint + unit tests                                                                                                     |
| D5  | Record shapes live in `packages/core` with a `v` field; the server accepts the current and previous `v`                                                                                                    | K2                                                                                                                       |
| D6  | One shared storage test suite, `outboxStoreContract(makeStore)`, that every store adapter must pass (IndexedDB now, SQLite later)                                                                          | Vitest                                                                                                                   |
| D7  | No service worker, Background Sync or `window` event code inside the engine; the web shell calls the engine's `kick()`                                                                                     | D1 lint                                                                                                                  |
| D8  | POS screens stay in `apps/dashboard`; `packages/ui` stays web-only; native screens later reuse `words.ts` and `core` rules, not components                                                                 | Existing import walls                                                                                                    |
| D9  | The engine never decides what the server will accept; it sends and records the answer                                                                                                                      | Review rule                                                                                                              |

---

## 10. Not verified today

1. MacBook Air 2017 → macOS 12 Monterey as the last supported version, and the Xcode version limit on Monterey: known, not re-checked.
2. Apple's Xcode 26 / iOS 26 SDK upload rule (since 2026-04-28) and Xcode 27.3 acceptance: search results, not Apple's page itself.
3. Google Play's US$25 fee: search result (support.google.com blocked here).
4. GitHub Actions being free for public repositories, macOS runners included: known, not re-checked.
5. EAS Build plan prices and monthly free builds: not checked (pricing page not opened).
6. `op-sqlite`, Capacitor SQLite plugins, Tauri and Electron details: known, not re-checked; versions not looked up.
7. Metro's `exports` support details: known, not re-checked against the current Metro docs.
