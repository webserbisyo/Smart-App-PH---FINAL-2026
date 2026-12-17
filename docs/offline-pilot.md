# Offline sales pilot (T183)

How selling without internet goes from built to a real shop (blueprint `docs/blueprints/offline-pos.md`, Phase H; decisions 14A and 15A). Offline selling stays **off for every real shop** until you decide the live pilot in Part B. The database itself refuses it for any shop that is not a test or sample shop.

Never paste a key in chat, a doc, a screenshot or the repo. It goes only into Railway.

## Part A: staging pilot (you, by hand, about 1 hour)

### A1. Give the staging API its signing key (5 minutes)

The key signs the prices in each phone's menu copy, so nobody can change a price on the phone. Without it, no phone can be turned on (Settings › Devices says it can't turn on).

1. On your Mac, open **Terminal** and run: `openssl rand -base64 48`
2. Copy the line it prints (about 64 characters). This is the key. Don't save it anywhere else.
3. Open [railway.com](https://railway.com) › project **smartapp-staging** › the **api** box › **Variables** › **New Variable**.
4. Name: `OFFLINE_PACK_KEY`. Value: paste the key. Press **Add**.
5. Railway redeploys by itself (about 2 minutes). Done when the **api** box shows a green **Active** deploy.

Use a different key for live later (Part B). Changing the key later only means every phone gets a fresh menu copy the next time it is online.

### A2. Turn it on for your staging test shop (2 minutes)

1. Open `https://staging-app.webserbisyo.com/admin` and sign in as Super Admin (authenticator code).
2. **Shops** › turn on **Show test shops** › open your test shop (for example Halo).
3. If **Test shop** is off, turn it on first.
4. Turn on **Sell without internet**. You see "Selling without internet is on".

### A3. Turn on the two phones (10 minutes)

On each phone, sign in to `https://staging-app.webserbisyo.com` as the test shop's owner.

- **Android (Chrome):** menu › **Install app** (or **Add to Home screen**), open the installed app.
- **iPhone (Safari):** Share › **Add to Home Screen**, open the app from the Home Screen. On iPhone it must be the Home Screen app, not Safari.

Then in the app: **Settings › Devices** › name the phone (for example "Counter Android") › **Sell offline on this phone**. Each phone gets a letter (A, B).

Check: Super Admin › **Offline phones** lists both phones with "All sent".

### A4. The by-hand checks (blueprint 10.6.5)

Do each on both phones unless it says one. Tick as you go:

- [ ] 1. In Settings › Devices, note whether "Saved for good" says Yes.
- [ ] 2. Airplane mode on. Sell 10 in New order (some to a member, some walk-in). Each shows "Saved · A-1", "A-2" …
- [ ] 3. Force-close the app, open it again (still airplane mode). The top bar says "10 not sent" and the list shows all 10.
- [ ] 4. Turn the phone off and on. Open the app in airplane mode. The 10 are still there.
- [ ] 5. Print one slip (Android: RawBT; iPhone: Save ticket picture). It says "Offline sale".
- [ ] 6. iPhone only: leave it 3 days with 2 unsent sales, untouched. Open it: the 2 are still there.
- [ ] 7. Airplane mode off, app open. Within 1 minute every sale gets an order number (Orders), and the member's stamps show on their phone.
- [ ] 8. With 1 unsent sale, try Log out: a dialog says the sale is not sent yet.
- [ ] 9. Fill the phone's storage (a long video), try a sale: it says the phone is full.
- [ ] 10. With sales queued offline, ask me to push any small change; reconnect: the sales send and the new version loads.
- [ ] 11. Order alerts (push) still arrive after that update.
- [ ] 12. Make a storefront order on another phone while one phone is offline; reconnect: its push alert arrives.

Also check Super Admin › **Offline phones** while a phone holds unsent sales: it shows "N not sent since …".

Done when all 12 pass on both phones with 0 lost and 0 doubled sales. Tell me which failed, with a screenshot.

### A5. The nightly test

GitHub › **Actions** › **Offline nightly** runs every night at 2:00 AM. T181 counts as done after it is green 3 nights in a row. A red run opens an issue named "Offline nightly failed"; send me the link.

## Part B: live pilot (later, needs your decisions)

Not started. Each step needs your yes:

1. **Live database.** The offline migration (`20261218100000_offline_sales`) is on dev/staging only. Your overnight rule: live only after a backup exists. Live is on Supabase Free (no backups), so first Supabase Pro (`launch.md` Part G1), then GitHub › Actions › **Apply migrations to live**.
2. **Live key.** A new `OFFLINE_PACK_KEY` on Railway **smartapp-live** › api (same steps as A1, a new key).
3. **Allow one real shop.** Today the database allows offline only for test and sample shops. A small new migration lets you turn it on for the one pilot shop. You pick the shop and give a one-word yes.
4. **Two weeks.** One phone at that shop. Look at Super Admin › Offline phones and the orders with offline notes every day.
5. **Stop rule.** Any lost or doubled sale: turn Sell without internet off for every shop, I fix it, and we restart from Part A.
