# Design tokens

Tokens are defined as plain CSS variables in `:root` and `.dark` in `packages/ui/src/styles/tokens.css` (OKLCH) and mapped into Tailwind v4 with `@theme inline` in `packages/ui/src/styles/globals.css`. Components use token classes (`bg-primary`, `text-success-text`), never hex, raw palette classes or arbitrary values: if a value is missing, add a token here first. Each colour has a `-foreground` partner with at least 4.5:1 contrast. Dark mode is a `.dark` class (custom variant), so the dashboard can have a switch. OKLCH needs Chrome 111 / Safari 16.4 or newer, the same minimum as Tailwind 4.

## Base (shadcn names)

`background`, `foreground`, `card`, `popover`, `primary`, `secondary`, `muted`, `accent`, `destructive`, `border`, `input`, `ring`, `sidebar-*`, `chart-1..6`. The `sidebar-*` tokens point at existing ones (`card`, `primary`, `accent`, `border`, `ring`) in light and dark, so the sidebar has no colours of its own. Start from shadcn `neutral`, then set:

| Token     | Meaning                                                | Light start            | Dark start             |
| --------- | ------------------------------------------------------ | ---------------------- | ---------------------- |
| `primary` | Main action (one filled button per screen), brand blue | `oklch(0.52 0.16 255)` | `oklch(0.70 0.14 255)` |
| `accent`  | Hover and selected surfaces, neutral grey              | shadcn default         | shadcn default         |
| `ring`    | Focus ring                                             | same as `primary`      | same as `primary`      |

## Meaning colours (fixed, never follow a shop's brand)

| Token         | Use only for                                                                            | Light start            | Dark start             |
| ------------- | --------------------------------------------------------------------------------------- | ---------------------- | ---------------------- |
| `success`     | Paid, done, open now                                                                    | `oklch(0.53 0.14 150)` | `oklch(0.72 0.17 150)` |
| `warning`     | Needs attention, waiting for proof, low stock                                           | `oklch(0.60 0.15 70)`  | `oklch(0.78 0.15 75)`  |
| `destructive` | Cancelled, rejected, delete                                                             | `oklch(0.58 0.21 27)`  | `oklch(0.65 0.20 25)`  |
| `info`        | Neutral notices, in progress                                                            | `oklch(0.50 0.12 243)` | `oklch(0.72 0.12 240)` |
| `member`      | Stamps, rewards, member badges (teal green; in shop apps the shop's colour, T260)       | `oklch(0.54 0.11 175)` | `oklch(0.78 0.13 172)` |
| `highlight`   | Celebration only (reward ready, order placed); marigold                                 | `oklch(0.78 0.16 72)`  | `oklch(0.78 0.16 72)`  |
| `tag`         | Best seller and Only 3 left tags on a photo (T251); the same bright amber on every page | `oklch(0.78 0.15 75)`  | `oklch(0.78 0.15 75)`  |

Each meaning colour also gets:

- `-foreground`: text on the solid colour (ensures >= 4.5:1 contrast; e.g. dark destructive-foreground is `oklch(0.145 0 0)` against `oklch(0.65 0.20 25)`).
- `-hover`: the solid colour on hover.
- `-text`: coloured text on a card or the page (plain `text-success` on white fails contrast).
- `-soft` and `-soft-foreground`: tinted background and its text, for badges and alerts. Library badge and alert variants are mapped to these once.

Also: `faint-foreground`, `border-strong`, `overlay` (scrim behind sheets), `skeleton`, `chart-1..6` (T84): one checked set in this order, blue, orange, aqua, violet, pink, then grey for Other, with dark steps; each thing a chart shows keeps one colour (a payment place by its setup order, members aqua), never one by size, and status colours (success, warning, destructive) never stand in for chart colours.

For the ReUI primitives (decision T28): `destructive-text`, `destructive-soft` and `destructive-soft-foreground` (destructive had no soft pair), `invert` / `invert-foreground` (near-black surface with light text in both themes, also light text on a photo scrim) and `focus` / `focus-foreground` (same values as `primary`). ReUI uses `-foreground` for dark text on a tint; ours means text on the solid colour, so `reui/badge` and `reui/alert` are mapped to `-soft`, `-soft-foreground` and `-text` once.

For banner words over a photo (decision R42): `scrim` (a near-black fade, the same in both themes) and `on-scrim` (white text on it).

## Smart App PH brand (dashboard and login only, decision T35)

`tokens.css` sets the same token names again under `:root[data-app='dashboard']`, so every installed part takes the brand with no class changes; the storefront never matches it. The owner picks one of **three looks** or System (decision T211), saved on the device:

- **Creamy white** (saved as `light`, the default): warm side nav and page, white cards, warm near-black text. Buttons are `#1557F5`, a little softer than the logo's `#0047FF`.
- **Smart App** (saved as `dark`, class `.dark`): near-black with a touch of blue. Button `#2F62F5` with white text, words `#7EA6FF` (T192).
- **Black** (class `.dark` plus `data-appearance="black"` on `<html>`): the warm black of the Stays app. It changes surfaces, words and edges only; buttons, status and order colours are Smart App's.
- **System**: Creamy white or Smart App with the device.

`member` = mint `#2DE8B3` with ink text (stamps and rewards only), radius 12 px. A token set for Creamy white must also be set for Smart App: the `:root[data-app]` block beats the shared `.dark` block. Any element with `data-appearance` and the `light` or `dark` class wears that look by itself (the picker's previews, `/kit/tokens`).

**Surface layers (decisions T97, T211).** Each surface sits on the layer below it; brand blue, mint and the logo gradient stay as accents. In the dark looks every step is at least 0.025 L apart, in Creamy white 0.02 (checked by the contrast test).

| Layer         | Token        | Creamy white | Smart App | Black     |
| ------------- | ------------ | ------------ | --------- | --------- |
| Side nav      | `sidebar`    | `#EFEAE1`    | `#0B0D10` | `#151513` |
| Page          | `background` | `#F9F7F2`    | `#121418` | `#1D1C1A` |
| Card, panel   | `card`       | `#FFFFFF`    | `#1D2026` | `#272624` |
| Menu, popover | `popover`    | `#FFFFFF`    | `#23272E` | `#2E2D2A` |
| Quiet fill    | `muted`      | `#F2EEE6`    | `#2A2E36` | `#34332F` |

Dark text is off-white, never pure white; nothing is pure black. Soft status and stage tints in dark sit at L 0.33, one step above the card. Live on `/kit/tokens`. The dashboard also gets motion 120 / 180 / 260 ms and warm `--elevation-*` (nearly flat in the dark looks). Utilities: `brand-gradient` (logo gradient, static, never behind text or on controls) and `frost` (top bar and dock: page colour at 82 %, 12 px blur, solid fallback). Logo files: `docs/brand/` (masters: gradient mark, flat blue mark, stacked lockup), `apps/dashboard/public/brand/` (web). Tab and app icons in `apps/dashboard/public/`: `favicon.ico` (16 and 32 flat blue, 48 gradient), `apple-touch-icon.png` (180), `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (ready for the PWA manifest). UX rules: `docs/ux.md` section 7.

## Shop brand (storefront only)

The owner picks one colour (default `#2456D3`, presets, or "use logo colour") and a surface, light or dark (`look.surface`, decision R2), and may set a page colour (`look.pageColor`, decision R52). `shopPalette(hex, surface, pageColor)` in core makes a 60/30/10 palette, set on the shop layout at runtime through `cssVars()`:

| Variable                    | Use                                    | Light shop                                                             | Dark shop                         |
| --------------------------- | -------------------------------------- | ---------------------------------------------------------------------- | --------------------------------- |
| `--shop-60`                 | Page background                        | near white: L 0.982, C ≤ 0.003 (no tint)                               | near black: L 0.16, C ≤ 0.008     |
| `--shop-30`                 | Cards, sheets, the glass bars          | white                                                                  | raised grey: L 0.215, C ≤ 0.01    |
| `--shop-10`                 | Main button, active tab, cart          | brand darkened until white text reaches 4.5:1; if it can't, black text | same                              |
| `--shop-10-foreground`      | Text on `--shop-10`                    | white or black, from the check                                         | same                              |
| `--shop-10-hover`           | Hover of `--shop-10`                   | 10 minus 0.06 L                                                        | same                              |
| `--shop-10-text`            | Brand-coloured text, links, focus ring | brand darkened until 4.5:1 on 60                                       | brand lightened until 4.5:1 on 30 |
| `--shop-10-soft`            | Chips, selected rows                   | L 0.95, C ≤ 0.035                                                      | L 0.3, C ≤ 0.06                   |
| `--shop-10-soft-foreground` | Text on `--shop-10-soft`               | brand darkened until 4.5:1                                             | brand lightened until 4.5:1       |

With a page colour (decision R52) the 60 is that colour, kept at L 0.89 to 0.98 (light) or 0.16 to 0.25 (dark) and chroma at most 0.08 (light) or 0.09 (dark). A light page keeps white cards and its chips sit 0.04 deeper than the page; a dark page gets cards 0.055 lighter than the page and chips another 0.1 up in the page's hue. `ShopTheme` then also sets `--muted`, `--accent`, `--border` and `--input` in the page's hue. A light brand (L 0.7 and up) keeps its colour with black text.

Utilities (Tailwind `@theme inline`): `bg-shop-60`, `bg-shop-30`, `bg-shop-10`, `text-shop-10-foreground`, `text-shop-10-text`, `bg-shop-10-soft`, `text-shop-10-soft-foreground`, `hover:bg-shop-10-hover` (any colour utility works with these names). `ShopTheme` (`packages/ui/src/compositions/shop-theme.tsx`, server-safe) sets these on a `display: contents` wrapper and also maps the app tokens to the shop (decision R18): `--background` = 60, `--card` and `--popover` = 30, `--primary` = 10, `--secondary` = 10 soft, `--ring` and `--focus` = 10 text, and `--foreground` for the surface. So every installed part (buttons, rings, inputs, badges) wears the shop's colours, never the app's default blue. A dark shop also gets the `.dark` class, so muted, border and state tokens switch to their dark values. In the storefront `withPortals` copies the same variables onto `<html>` while a shop is open, because sheets, dialogs and toasts render outside the wrapper. `--shop-color` keeps the older `bg-shop` / `text-shop` utilities on the same colour. `tokens.css` holds the light defaults for `#2456D3`. When darkening would move L more than 0.2, the colour is kept and the text turns black (very light brands such as pale yellow). With black text the hover goes 0.06 lighter instead of darker so the text stays readable. Presets: `BRAND_COLOR_PRESETS` in core (the default blue, green, orange, magenta, a very light yellow and a very dark navy); the contrast test runs all of them and the 5 demo brands on both surfaces, and 10 colours on 5 looks for words, links, chips and the Today badge (T206). Never use `text-shop-10` for words: `text-shop-10-text` or `text-primary`. `theme-color` is the shop's 60, so the phone's status bar meets the glass top bar.

Prices stay in the text colour, never the brand colour. Status colours never follow the brand. In shop apps the member colours follow the shop's own colour (T260); the dashboard keeps mint.

## Order status tones

| Status                      | Tone | Icon idea (lucide) |
| --------------------------- | ---- | ------------------ |
| Amber means "it needs you". |

| Status                         | Tone          | Icon idea (lucide)        |
| ------------------------------ | ------------- | ------------------------- |
| Placed (new), out for delivery | `info`        | `bell`, `bike`            |
| Preparing                      | `warning`     | `chef-hat`                |
| Ready, completed               | `success`     | `check`                   |
| Cancelled, late                | `destructive` | `x-circle`, `alarm-clock` |
| Expired                        | `muted`       | `clock`                   |

| Payment | Tone      | Words                             |
| ------- | --------- | --------------------------------- |
| Unpaid  | `muted`   | "Unpaid" (COD: "Pay on delivery") |
| Pending | `warning` | "To verify" (owner: "To check")   |
| Paid    | `success` | "Paid"                            |

The mapping lives once in `packages/core` (`STATUS_TONE`) and is used by every badge.

### Busy days (Orders calendar, decisions T95, T159)

One colour, `busy` (sky since T198, so amber keeps one meaning), fills the steps of a 3-step bar under each day on the Orders calendar (T159): 1 step Quiet, 2 Steady, 3 Busy, empty steps `muted`. Length carries the level, so it reads the same in light and dark and needs no shade-telling. Full turns the whole bar `destructive` with its word and icon; Closed uses the `bg-stripes` utility. Never the brand blue, which stays for today (blue circle on the date) and the picked day (blue outline). Replaces T95's `heat-1..3` fills.

### One meaning per colour (dashboard Orders, Calendar, Home, Messages, decision T198)

| Colour | Means                                                         | Never used for            |
| ------ | ------------------------------------------------------------- | ------------------------- |
| Blue   | New; any button that moves the order along                    | a note, a first order     |
| Sky    | Preparing or Packing; how busy a day is                       | a button                  |
| Green  | Ready, Paid                                                   | a button                  |
| Violet | Out (and the Delivery type)                                   | a button                  |
| Amber  | Money that needs the owner (to check, to collect), almost due | Preparing, notes, booked  |
| Red    | Late, still open, full, cancelled; numbers that need you now  | something that can wait   |
| Grey   | Nothing to do yet: not paid yet, COD, booked, notes, done     | something that is waiting |

A step button is blue or amber, or a plain outline "See order" (`apps/dashboard/src/app/orders/step-button.tsx`). See them together on `/kit/dashboard`.

### Stage colours (dashboard Orders, decision T56)

One colour per board stage, each with a solid (`stage-*`: dots, column bars, rings), a soft background (`stage-*-soft`) and a text colour (`stage-*-text`). The storefront keeps the status tones above. A stage always shows as icon + word + colour.

| Stage             | Token             | Light (solid / soft / text)                                  | Dark (solid / soft / text)                            | Icon                               |
| ----------------- | ----------------- | ------------------------------------------------------------ | ----------------------------------------------------- | ---------------------------------- |
| New               | `stage-new`       | `oklch(0.53 0.22 263)` / `0.955 0.03 264` / `0.44 0.2 263`   | `0.69 0.16 263` / `0.33 0.08 263` / `0.85 0.09 263`   | `bell-ring`                        |
| Preparing/Packing | `stage-preparing` | `oklch(0.6 0.12 235)` / `0.95 0.035 230` / `0.44 0.09 238`   | `0.76 0.12 230` / `0.33 0.055 232` / `0.87 0.075 225` | `chef-hat` (retail `package-open`) |
| Ready             | `stage-ready`     | `oklch(0.62 0.15 150)` / `0.955 0.045 150` / `0.44 0.11 150` | `0.74 0.16 150` / `0.33 0.06 150` / `0.87 0.11 150`   | `package-check`                    |
| Out               | `stage-out`       | `oklch(0.56 0.2 295)` / `0.955 0.035 300` / `0.45 0.19 295`  | `0.7 0.16 295` / `0.33 0.08 295` / `0.86 0.09 295`    | `bike`                             |
| Done              | `stage-done`      | `oklch(0.62 0.02 265)` / `0.95 0.008 265` / `0.45 0.03 260`  | `0.6 0.02 265` / `0.33 0.03 262` / `0.86 0.015 265`   | `circle-check`                     |

Every `*-text` on its `*-soft` and on `card` is at least 6:1 in both themes (`packages/ui/test/tokens-contrast.test.ts`). The classes live once in `apps/dashboard/src/app/orders/stage.ts`.

### Blue and red ink (dark dashboard, decision T192)

In the dark dashboard `primary` is a deep blue that carries white text (buttons, counts, the dock's +), too deep to read as words on a dark page. `text-primary` and `text-destructive` therefore take `--primary-ink` and `--destructive-ink` there by themselves (`--text-color-*` in `globals.css`); inside a shop's page or preview the ink is the shop's `--shop-10-text`, the shade that reads on its cards (T206); elsewhere they are the fill's own colour. `primary-soft` is the quiet blue behind the open place in the menu and the open row in a list; words on it use `text-primary`.

### Order type colours (dashboard Orders, decision T191)

How an order goes out has one colour everywhere: the filter tiles, the badge on a customer's face, the "Pickup · #025 · 10:30 AM" line, the Day rail and the calendar key. Always with its icon and word. Stage colours stay as they are.

| Type     | Token           | Icon           | Light (solid / soft / text)                                      | Dark (solid / soft / text)                               |
| -------- | --------------- | -------------- | ---------------------------------------------------------------- | -------------------------------------------------------- |
| Walk-in  | `type-walk`     | `store`        | `oklch(0.722 0.11 216)` / `0.938 0.032 211` / `0.46 0.085 218`   | `0.722 0.11 216` / `0.32 0.045 216` / `0.79 0.104 215`   |
| Pickup   | `type-pickup`   | `shopping-bag` | `oklch(0.702 0.161 359)` / `0.933 0.034 355` / `0.48 0.17 4`     | `0.702 0.161 359` / `0.31 0.062 352` / `0.775 0.125 358` |
| Delivery | `type-delivery` | `bike`         | `oklch(0.677 0.186 291)` / `0.924 0.041 296` / `0.473 0.212 287` | `0.677 0.186 291` / `0.31 0.074 291` / `0.775 0.128 293` |

`type-*` is the badge fill (with `type-*-foreground` on it), `type-*-soft` the tile, `type-*-text` the words, at least 4.5:1 on the soft tile, on `card` and on `muted`. The classes live once in `apps/dashboard/src/app/orders/type-look.ts`.

### Letter circles (decision T191)

A customer with no picture shows the first letter of their name on one of 5 picture backgrounds: `avatar-sky`, `avatar-mint`, `avatar-sun`, `avatar-blush`, `avatar-lilac`. `letterTheme()` in `packages/core/src/rules/avatar.ts` picks it from the name, so a person keeps one colour; a walk-in with no name shows A, coloured by the order number.

### Picture backgrounds (decisions T68, T95)

Eight backgrounds behind the owner's face or initials, the same in light and dark (faces need a light ground): `avatar-sky`, `avatar-mint`, `avatar-sun`, `avatar-blush`, `avatar-lilac`, `avatar-sand` (initials in `avatar-ink`), and `avatar-navy`, `avatar-brand` (initials in `avatar-ink-on-dark`). Members use the same eight (T95). The classes live once in `packages/ui/src/compositions/avatar-theme.ts`.

## Type, shape, motion

- Font: Plus Jakarta Sans (variable, self-hosted); numbers with `tabular-nums`. Shops pick one of 8 font pairs (decision T79): `--font-sans` is the body font and `--font-heading` the title font (`font-heading`; `h1` to `h3` get it by themselves), set by `ShopTheme` from `packages/ui/src/lib/font-pairs.ts`. Money as `₱1,234` (no `.00` for whole pesos); prices never wrap.
- Type scale: 12, 14, 16, 18, 22, 28 px (in rem, so the phone's text size setting scales the app). Weights 400 and 600; 700 only for prices and order numbers.
- Space: 4 px grid. Page gutter 16 px on phone, 24 px on desktop. Card padding 16 px phone, 20 px desktop.
- Radius: shadcn default scale with `--radius: 0.625rem` in `:root` and mapped in `@theme inline` (`--radius-sm: calc(var(--radius) * 0.6)`, `--radius-md: calc(var(--radius) * 0.8)`, `--radius-lg: var(--radius)`, `--radius-xl: calc(var(--radius) * 1.4)`); chips and pills fully round.
- Elevation: `--elevation-xs..xl` with utilities `elevation-xs..xl` (compose with `ring-*`); warm in the dashboard. In the dark looks a lighter surface plus a 1 px edge instead of a darker shadow.
- Extra motion tokens: `--ease-enter` (things appearing), `--ease-exit` (leaving), `--duration-celebrate` 500 ms (stamp filled, reward unlocked), utilities `ease-enter`, `ease-exit`, `duration-celebrate`; `tracking-display` (-0.01em) for headings and numbers 24 px and up.
- Layers (z-index, lowest first): content, sticky bars, basket bar, dock, sheet and dialog, toast.
- Shell sizes (in `tokens.css`): top bar 56 px phone / 64 px desktop; dock `--dock-height` 4rem (64 px), `--dock-offset` 0.75rem (12 px) above the safe area, 1rem from each side, max `--dock-max-width` 27.5rem (440 px); header: the top bar uses `--shell-header-height` 4rem (64 px) and `--shell-header-height-collapsed` 3rem (48 px, sidebar-07's `h-16` / `h-12`) through `h-shell-header` and `sidebar-collapsed:h-shell-header-collapsed`; on the touch tablet rail the collapsed height is the rail width. The sidebar header needs no height class: its `p-2` plus the `size="lg"` button is already 64 px expanded, 48 px collapsed (60 px on the touch rail). The top bar is `box-content` so its 1 px border sits below the shared height and the logo, trigger and breadcrumb share one centre line; rail: on desktop shadcn's default 3rem (48 px: a 32 px icon button plus 8 px padding each side, so icons and avatars sit on one centre line); on the tablet touch rail `--rail-width` 3.75rem (60 px: a 44 px target plus the same padding); sidebar `--shell-sidebar-width` 15.5rem (248 px). The installed sidebar sets its own `--sidebar-width` and `--sidebar-width-icon` inline, so the dashboard shell passes `--sidebar-width: var(--shell-sidebar-width)` to `SidebarProvider` through `cssVars()`, plus `--sidebar-width-icon: var(--rail-width)` on tablet only.
- Motion: fast 120 ms (buttons), base 200 ms (page enter), slow 300 ms (sheets); exits 0.75 of the entrance; ease `cubic-bezier(0.2, 0, 0, 1)`. Page enter fades and rises 8 px; list stagger 40 ms on the first 6 items only; press scales to 0.98. Nothing over 400 ms. Under `prefers-reduced-motion`: opacity only, no confetti. Confetti only when a reward is ready, once.
- Three looks and System for the dashboard; storefront light only.
- `--scrollbar`: the bar that shows only while a dashboard list moves (`packages/ui/src/lib/quiet-scrollbars.ts`).
- Motion tokens (`tokens.css`): `--duration-fast` 120 ms, `--duration-base` 200 ms, `--duration-slow` 300 ms, `--ease-standard` `cubic-bezier(0.2, 0, 0, 1)`, `--ease-spring` `cubic-bezier(0.34, 1.56, 0.64, 1)` (a small overshoot: Like Toggle heart, stamp press), `--ease-glide` `cubic-bezier(0.32, 0.72, 0, 1)` (a soft settle, no overshoot: the dock's sliding pill); utilities `duration-fast`, `duration-base`, `duration-slow`, `ease-standard`, `ease-spring`. `animate-spin-slow` (3 s turn) drives the open-shop status ring; `heart-shadow` and `heart-glow` give an icon a soft drop shadow or a brand glow; `cart-bump` pops the cart button when an item is added; `dock-indicator` is the storefront dock's sliding pill (moved by transform from `--dock-index` and `--dock-tabs`) and `dock-pop` pops the active dock icon. `glass` is the frosted surface of the storefront top bar (once scrolled) and dock (decision R6): card colour at 72 %, blur, soft edge, solid card where blur is missing. Reduced motion stops them all (globals.css).
- Layer tokens: `--z-sticky` 10, `--z-basket` 20, `--z-dock` 30, `--z-sheet` 50, `--z-toast` 60, `--z-confetti` 70, `--z-splash` 80; utilities `z-sticky`, `z-basket`, `z-dock`, `z-sheet`, `z-toast`, `z-confetti`, `z-splash`.
- Reduced motion: one rule in `globals.css` sets every animation and transition to near zero and `scroll-behavior: auto`, so library parts with built-in animation calm down without editing their files.
- Motion utilities (off under reduced motion): `stamp-land` and `stamp-ring` (a customer's new stamp comes down on its slot, 800 ms, `--stamp-delay` staggers several, T259), `press-stamp` (scale 1.3 → 0.95 → 1 with a -8° turn, 300 ms), `draw-check` (on an SVG path with `pathLength="1"`, 400 ms).
- Brand marks (T156): `brand-chip` (white in both themes) and `brand-chip-edge` (a faint ring) for the white surface GCash and Maya sit on (`bg-brand-chip ring-1 ring-brand-chip-edge`).
- Receipt paper: `paper` / `paper-foreground` (`bg-paper`, `text-paper-foreground`) and `receipt-edge-top` / `receipt-edge-bottom` (torn edges). Key and pill shadows for the vendored Opensource UI parts: `shadow-key-raised`, `shadow-key-sunken`, `shadow-key-done`, `shadow-pill`, `shadow-pill-pressed`; `like-particle` (kit only).

## Variants and utilities (in `globals.css`)

Named variants instead of brackets: `keyboard-open:` (`data-keyboard="open"`), `shell-phone:` / `shell-tablet:` / `shell-desktop:` (`data-shell` on the shell root), `sidebar-collapsed:` (inside a shell whose sidebar is collapsed to icons), `tablet-rail:` (touch only: items in the collapsed sidebar on the tablet rail; outranks the sidebar's own collapsed sizes so targets stay 44 px), `pointer-coarse:`, `hover-hover:`; nav links carry `data-active`, so active styles use `data-active:`. Stepper and timeline parts carry `data-state` and `data-orientation`: `state-active:`, `state-completed:`, `state-inactive:`, `orientation-vertical:`, which compound with `group-*` (`group-state-active/step:`, `group-orientation-vertical/timeline:`). Shared utilities: `pressable` (scale 0.98, `touch-action: manipulation`), `tabular`, `pt-safe` / `pb-safe`, `pb-dock` (room for the dock plus the safe area), `dock-pill` (dock height, max width and bottom offset), `scrollbar-none`, `scrollbar-fine` (a box that scrolls without the browser's bar; the fade says it scrolls), `scrollbar-row` (a sideways row that keeps a thin bar for a mouse), `h-full-less-<n>` (full height minus a spacing step, for stepper and timeline lines), `max-h-vh-<n>` (max height as n% of the viewport, for scrolling sheet and dialog bodies), `progress-thin` (a 4 px progress track), `progress-member` (mint fill, stamps in the basket). Orders final pass (T95): `max-h-fill-<n>` (max height of the viewport less n spacing steps, never under 420 px, for a table that scrolls inside), `bg-stripes` (muted with diagonal border-colour stripes, for Closed calendar days). Round 2 (decisions R32, R38, R41): `banner-fill` (the active banner dot fills over `--banner-delay`), `banner-zoom` and `banner-copy` (slow zoom and words rising on the active slide), `print-feed` and `print-head` (the order slip feeding out of the printer, with the paper jam), and `animate-pulse-ripple` (the Pulsating Button's ripple, three pulses). Round 3 (decisions R46, R51): `pull-shift` and `pull-ring` (pull to refresh: the page and the ring follow `--pull`, `--pull-y`, `--pull-scale` and `--pull-fade`, set through `setCssVars`), and `app-splash` (the installed app's launch splash: hidden in a browser tab, fades out in the installed app). All stop under reduced motion. Toasts (T04): the toast viewport sits on `--z-toast`, above open sheets and drawers, so Undo stays reachable; below 1024 px it lifts above the storefront dock. Both are unlayered rules in `globals.css`, keyed on `data-slot`. A new one-off style becomes a utility here, not an arbitrary value.

## Contrast test

A Vitest in `packages/ui` reads `tokens.css` and checks every pair in light and dark, and in the dashboard's three looks: text 4.5:1; borders, focus rings and chart marks 3:1. It also runs `shopPalette()` on the 5 demo brand colours and the presets.
