// A fresh day for the sample shops (decision T239, founder 2026-12-30): one click before filming, and every page of
// the dashboard has new orders, payments to check, members and sales, all counted back from this moment.
//
// Run by the GitHub workflow "Fresh sample data" (staging or live). Never on Railway, never in the app.
//
// Safety:
// - Only shops whose link is in SHOPS AND that are marked Demo or Test. Any other shop stops the run untouched.
// - It replaces those shops' orders, stamps and sample members. Menus, looks, settings, logins and members with an
//   email login stay as they are.
// - One transaction per shop. If something fails, that shop stays as it was.
// - Rows go straight into the database, so no email, phone alert or Meta event is ever made. Phone numbers are
//   0917 555 xxxx samples.
// - The log shows counts only (the repository is public).
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';
import { z } from 'zod';

const SHOPS = [
  'kanto-smash',
  'aqualinis',
  'tala-apparel',
  'kape-juan',
  'lola-remy',
  'halo-dessert-bar',
  'salu-salo',
];
const MEMBERS = 36;
const PAST_DAYS = 30;
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

const env = z
  .object({
    TARGET_DB_URL: z.string().min(1),
    TARGET_SUPABASE_URL: z.url(),
    TARGET_SECRET_KEY: z.string().min(20),
    SHOP: z.string().default('all'),
  })
  .parse(process.env);

type Row = Record<string, unknown>;

// ---------- the database ----------

// The pooler's address starts with aws-0, aws-1 and so on, depending on when the project was made: `{n}` in the
// address means try each. Its certificate is signed by Supabase's own CA, which the runner doesn't have.
async function connect(url: string): Promise<pg.Client> {
  const local = /@(127\.0\.0\.1|localhost)[:/]/.test(url);
  let last: unknown = new Error('no address');
  for (const n of url.includes('{n}') ? ['0', '1', '2'] : ['']) {
    const client = new pg.Client({
      connectionString: url.replace('{n}', n),
      ssl: local ? false : { rejectUnauthorized: false },
      connectionTimeoutMillis: 15_000,
    });
    try {
      await client.connect();
      return client;
    } catch (error) {
      last = error;
    }
  }
  throw last;
}

const db = await connect(env.TARGET_DB_URL);
const storage = createClient(env.TARGET_SUPABASE_URL, env.TARGET_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
}).storage;

async function read<T>(schema: z.ZodType<T>, sql: string, params: unknown[] = []): Promise<T[]> {
  const res = await db.query(sql, params);
  return z.array(schema).parse(res.rows);
}

async function insert(table: string, rows: Row[]): Promise<void> {
  const first = rows[0];
  if (!first) return;
  const cols = Object.keys(first)
    .map((c) => `"${c}"`)
    .join(', ');
  await db.query(
    `insert into public.${table} (${cols})
     select ${cols} from jsonb_populate_recordset(null::public.${table}, $1::jsonb)`,
    [JSON.stringify(rows)],
  );
}

// ---------- chance ----------

const rand = Math.random;
const int = (from: number, to: number) => from + Math.floor(rand() * (to - from + 1));
const chance = (p: number) => rand() < p;
function pick<T>(list: readonly T[]): T {
  const one = list[Math.floor(rand() * list.length)];
  if (one === undefined) throw new Error('Nothing to pick from.');
  return one;
}
function shuffle<T>(list: readonly T[]): T[] {
  return list
    .map((value) => ({ value, at: rand() }))
    .sort((a, b) => a.at - b.at)
    .map((x) => x.value);
}
/** The first ones much more often than the last ones, so the shop has clear best sellers. */
function favourite<T>(list: readonly T[]): T {
  const one = list[Math.floor(rand() ** 2.2 * list.length)];
  return one ?? pick(list);
}
const CODE = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const code = (n: number) => Array.from({ length: n }, () => pick([...CODE])).join('');

// ---------- Manila time ----------

const manila = (ms: number) => new Date(ms + 8 * 60 * MIN);
const dayOf = (ms: number) => manila(ms).toISOString().slice(0, 10);
const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
const at = (day: string, minutes: number) => Date.parse(`${day}T00:00:00+08:00`) + minutes * MIN;
const iso = (ms: number) => new Date(ms).toISOString();
const minutesOf = (clock: string) => {
  const [h = 0, m = 0] = clock.split(':').map(Number);
  return h * 60 + m;
};

// ---------- words of the sample customers ----------

const FIRST = (
  'Maria Jose Angelica Mark Kristine Paolo Bea Carlo Jasmine Miguel Trisha Ramon Althea Joshua Camille Dennis Nicole ' +
  'Aldrin Patricia Jerome Danica Rico Hannah Vincent Clarisse Marvin Isabel Noel Katrina Enzo Liza Gabriel Rowena ' +
  'Francis Mylene Adrian Grace Kenneth Sheila Ronald Bianca Emman Joy Lester Aileen Nathan Cherry Ralph Diane Oscar'
).split(' ');
const LAST = (
  'Santos Reyes Cruz Bautista Garcia Mendoza Torres Flores Villanueva Ramos Aquino Navarro Castillo Domingo Salazar ' +
  'Mercado Pascual Soriano Valdez Aguilar Dizon Manalo Lim Tan Chua Ocampo Magno Velasco Tolentino Rivera'
).split(' ');
const STREETS = [
  '12 Mabini St.',
  '88 Rizal Ave.',
  '5 Sampaguita St.',
  '27 Bonifacio St.',
  '143 Katipunan Ave.',
  '9 Narra St.',
  '61 Luna St.',
  'Unit 4B, Sunrise Residences',
  '30 Acacia Lane',
  '7 Del Pilar St.',
];
const LANDMARKS = [
  'Beside the blue gate',
  'Near the chapel',
  'Across the sari-sari store',
  'Ask the guard at the lobby',
  'White house, second floor',
];
const NOTES = [
  'Please pack it separately, thank you!',
  'Text me when it is ready po.',
  'Paki-double check po, thanks!',
  'I will pay the exact amount.',
  'Leave it with the guard please.',
];
const COMMENTS = [
  'Always on time and well packed. Thank you po!',
  'So easy to order. No more waiting in line.',
  'Suki na kami dito. Will order again!',
  'Mabilis and very friendly. Highly recommended.',
  'My family loves it. Salamat!',
  null,
  null,
];
const CANCELS = ['Customer changed their mind', 'Ordered twice by mistake', 'An item is sold out'];
const FACES = ['people', 'soft', 'fun', 'adventure'] as const;
const THEMES = ['sky', 'mint', 'sun', 'blush', 'lilac', 'sand'] as const;

const names = shuffle(FIRST.flatMap((f) => LAST.map((l) => `${f} ${l}`)));
let nameNo = 0;
const nextName = () => names[nameNo++ % names.length] ?? 'Maria Santos';

// ---------- one shop ----------

const ShopSchema = z.object({
  id: z.string(),
  slug: z.string(),
  is_demo: z.boolean(),
  is_test: z.boolean(),
  walk_in_on: z.boolean(),
  pickup_on: z.boolean(),
  delivery_on: z.boolean(),
  days_ahead: z.number(),
  prep_minutes: z.number(),
  downpayment_kind: z.enum(['percent', 'amount']).nullable(),
  downpayment_value: z.number().nullable(),
});
type Shop = z.infer<typeof ShopSchema>;

interface Sellable {
  itemId: string;
  variantId: string | null;
  name: string;
  label: string | null;
  price: number;
}
interface Group {
  item_id: string;
  min_pick: number;
  options: { id: string; name: string; price: number; first: boolean }[];
}
interface Person {
  id: string;
  name: string;
  phone: string | null;
  joinedAt: number;
}
type Status =
  'placed' | 'preparing' | 'ready' | 'out_for_delivery' | 'completed' | 'cancelled' | 'expired';
type Kind = 'walk_in' | 'pickup' | 'delivery';

interface Plan {
  status: Status;
  placedAt: number;
  scheduledAt?: number;
  type?: Kind;
  /** `pending`: a payment photo waits for the owner. */
  pay?: 'paid' | 'unpaid' | 'pending';
  online?: boolean;
  seen?: boolean;
}

async function fresh(shop: Shop, now: number): Promise<void> {
  const own = [shop.id];
  const hours = await read(
    z.object({ weekday: z.number(), opens: z.string(), closes: z.string() }),
    `select weekday, opens::text, closes::text from public.opening_hours where tenant_id = $1 order by opens`,
    own,
  );
  const closed = new Set(
    (
      await read(
        z.object({ date: z.string() }),
        `select date::text from public.closures where tenant_id = $1`,
        own,
      )
    ).map((c) => c.date),
  );
  const accounts = await read(
    z.object({
      id: z.string(),
      method: z.enum(['cash', 'cod', 'gcash', 'maya', 'bank', 'qr_ph']),
    }),
    `select id, method from public.payment_accounts where tenant_id = $1 and removed_at is null order by sort`,
    own,
  );
  const items = await read(
    z.object({
      itemId: z.string(),
      variantId: z.string().nullable(),
      name: z.string(),
      label: z.string().nullable(),
      price: z.number(),
    }),
    `select i.id as "itemId", v.id as "variantId", i.name, x.label,
       coalesce(v.price_override, i.base_price + coalesce(x.extra, 0))::int as price
     from public.items i
     left join public.item_variants v on v.item_id = i.id
     left join lateral (
       select string_agg(a.label, ' · ' order by ax.position) as label, sum(a.price_delta) as extra
       from public.item_variant_values vv
       join public.item_axis_values a on a.id = vv.axis_value_id
       join public.item_axes ax on ax.id = a.axis_id
       where vv.variant_id = v.id) x on true
     where i.tenant_id = $1 and i.status = 'active' and i.notice_days <= 1
       and coalesce(v.availability, 'available') = 'available'
     order by i.featured desc, i.sort, v.sort`,
    own,
  );
  const groups: Group[] = await read(
    z.object({
      item_id: z.string(),
      min_pick: z.number(),
      options: z.array(
        z.object({ id: z.string(), name: z.string(), price: z.number(), first: z.boolean() }),
      ),
    }),
    `select ig.item_id, g.min_pick,
       json_agg(json_build_object('id', o.id, 'name', o.name, 'price', o.price_delta, 'first', o.is_default)
         order by o.is_default desc, o.sort) as options
     from public.item_option_groups ig
     join public.option_groups g on g.id = ig.group_id
     join public.options o on o.group_id = g.id and not o.sold_out
     where ig.tenant_id = $1 group by ig.item_id, ig.group_id, g.min_pick`,
    own,
  );
  const fees = (
    await read(
      z.object({ fee: z.number() }),
      `select fee from public.delivery_distance_rows where tenant_id = $1
       union all select fee from public.delivery_zones where tenant_id = $1`,
      own,
    )
  ).map((f) => f.fee);
  const [card] = await read(
    z.object({
      status: z.string(),
      min_order_total: z.number(),
      stamps_needed: z.number(),
      welcome_stamps: z.number(),
      max_earned: z.number().nullable(),
      reward_kind: z.string(),
      reward_amount: z.number().nullable(),
      reward_title: z.string(),
      one_per_customer: z.boolean(),
    }),
    `select * from public.stamp_cards where tenant_id = $1`,
    own,
  );
  const [owner] = await read(
    z.object({ id: z.string() }),
    `select id from public.staff where tenant_id = $1 and role = 'owner' and off_at is null limit 1`,
    own,
  );
  if (items.length === 0) throw new Error('The shop has no items to sell.');

  const byItem = new Map<string, Sellable[]>();
  for (const s of items) byItem.set(s.itemId, [...(byItem.get(s.itemId) ?? []), s]);
  // The same few items lead every day, the rest changes.
  const menu = [...byItem.values()];
  const ranked = [...menu.slice(0, 4), ...shuffle(menu.slice(4))];

  const today = dayOf(now);
  const openOn = (day: string) =>
    closed.has(day) ? [] : hours.filter((h) => h.weekday === weekdayOf(day));
  /** A moment inside the opening hours of a day, on a 15-minute step for bookings. */
  const momentOn = (day: string, from = -Infinity, to = Infinity, step = 1): number | null => {
    const spans = openOn(day)
      .map((h) => ({
        from: Math.max(at(day, minutesOf(h.opens) + 20), from),
        to: Math.min(at(day, minutesOf(h.closes) - 20), to),
      }))
      .filter((s) => s.to - s.from > step * MIN);
    if (spans.length === 0) return null;
    const span = pick(spans);
    const size = step * MIN;
    return Math.ceil((span.from + rand() * (span.to - span.from - size)) / size) * size;
  };

  // ---------- clean ----------

  await db.query(`delete from public.stamp_entries where tenant_id = $1`, own);
  await db.query(`delete from public.reward_claims where tenant_id = $1`, own);
  await db.query(`delete from public.orders where tenant_id = $1`, own);
  await db.query(`delete from public.order_counters where tenant_id = $1`, own);
  await db.query(`delete from public.item_daily_counts where tenant_id = $1`, own);
  await db.query(
    `delete from public.members where tenant_id = $1 and user_id is null and phone like '+63917555%'`,
    own,
  );
  // "Your plan needs paying" must not sit on Home in a video. Sample shops are in no money total.
  await db.query(
    `update public.tenants set paid_until = greatest(paid_until, current_date + 60) where id = $1`,
    own,
  );
  await db.query(
    `update public.shop_settings set paused = false, busy_until = null where tenant_id = $1`,
    own,
  );

  // ---------- members ----------

  const people: Person[] = (
    await read(
      z.object({
        id: z.string(),
        name: z.string(),
        phone: z.string().nullable(),
        joined_at: z.coerce.date(),
      }),
      `select id, name, phone, joined_at from public.members where tenant_id = $1 and erased_at is null`,
      own,
    )
  ).map((m) => ({ id: m.id, name: m.name, phone: m.phone, joinedAt: m.joined_at.getTime() }));
  const taken = new Set(
    (
      await read(
        z.object({ d: z.string() }),
        `select member_code_digits as d from public.members where tenant_id = $1 and member_code_digits is not null`,
        own,
      )
    ).map((c) => c.d),
  );
  const letters = shop.slug
    .replace(/[^a-z]/g, '')
    .slice(0, 2)
    .toUpperCase();
  const memberRows: Row[] = [];
  for (let i = 0; i < MEMBERS; i++) {
    let digits = String(int(1000, 9999));
    while (taken.has(digits)) digits = String(int(1000, 9999));
    taken.add(digits);
    // 4 joined today, the rest over the last 45 days.
    const joinedAt = i < 4 ? now - int(5, 180) * MIN : now - int(2, 45) * DAY - int(0, 600) * MIN;
    const person = {
      id: randomUUID(),
      name: nextName(),
      phone: `+63917555${String(1000 + i * 7 + int(0, 6)).padStart(4, '0')}`,
      joinedAt,
    };
    people.push(person);
    memberRows.push({
      id: person.id,
      tenant_id: shop.id,
      name: person.name,
      phone: person.phone,
      member_code: `${letters}-${digits}`,
      avatar: chance(0.75)
        ? { kind: 'face', style: pick(FACES), face: int(1, 12), theme: pick(THEMES) }
        : null,
      joined_at: iso(joinedAt),
      created_at: iso(joinedAt),
      updated_at: iso(joinedAt),
    });
  }
  await insert('members', memberRows);
  await insert(
    'consents',
    memberRows.flatMap((m) =>
      ['terms', 'privacy'].map((kind) => ({
        id: randomUUID(),
        tenant_id: shop.id,
        member_id: m['id'],
        kind,
        version: '2026-11',
        given: true,
        created_at: m['joined_at'],
      })),
    ),
  );
  // Suki order again and again; most members only now and then.
  const suki = shuffle(people);

  // ---------- which orders ----------

  const plans: Plan[] = [];
  for (let d = PAST_DAYS; d >= 1; d--) {
    const day = dayOf(now - d * DAY);
    const weekend = [0, 5, 6].includes(weekdayOf(day));
    for (let i = weekend ? int(4, 6) : int(2, 4); i > 0; i--) {
      const placedAt = momentOn(day);
      if (placedAt === null) continue;
      const roll = rand();
      plans.push({
        status: roll < 0.93 ? 'completed' : roll < 0.98 ? 'cancelled' : 'expired',
        placedAt,
      });
    }
  }
  const wanted = 24;
  const opened = openOn(today).map((h) => at(today, minutesOf(h.opens)));
  const start = opened.length > 0 ? Math.min(...opened) : now;
  // Early in the morning there is less behind us: about one finished order for every 20 minutes since opening.
  const done = Math.max(0, Math.min(wanted, Math.floor((now - start - 45 * MIN) / (20 * MIN))));
  for (let i = 0; i < done; i++) {
    const placedAt = momentOn(today, start, now - 45 * MIN);
    if (placedAt !== null) plans.push({ status: 'completed', placedAt });
  }
  if (done > 6) plans.push({ status: 'cancelled', placedAt: now - int(60, 120) * MIN });

  // On the board now, nothing late.
  const prep = Math.max(10, shop.prep_minutes);
  const ago = (share: number) => now - Math.round(prep * share) * MIN;
  const away: Kind = shop.delivery_on ? 'delivery' : 'pickup';
  const counter: Kind = shop.pickup_on ? 'pickup' : 'walk_in';
  plans.push(
    { status: 'placed', placedAt: ago(0.05), type: counter, online: true, seen: false },
    { status: 'placed', placedAt: ago(0.1), type: away, online: true, seen: false },
    { status: 'placed', placedAt: ago(0.2), type: 'walk_in', pay: 'paid' },
    { status: 'placed', placedAt: ago(0.25), type: counter, online: true, pay: 'pending' },
    { status: 'placed', placedAt: ago(0.3), type: away, online: true, pay: 'pending' },
    { status: 'placed', placedAt: ago(0.35), type: counter, online: true, pay: 'pending' },
    { status: 'preparing', placedAt: ago(0.4), type: counter, online: true, pay: 'paid' },
    { status: 'preparing', placedAt: ago(0.5), type: 'walk_in', pay: 'paid' },
    { status: 'preparing', placedAt: ago(0.55), type: away, online: true, pay: 'paid' },
    { status: 'ready', placedAt: ago(0.7), type: counter, online: true },
    { status: 'ready', placedAt: ago(0.75), type: 'walk_in', pay: 'paid' },
  );
  if (shop.delivery_on)
    plans.push(
      { status: 'out_for_delivery', placedAt: ago(0.8), type: 'delivery', online: true },
      {
        status: 'out_for_delivery',
        placedAt: ago(0.85),
        type: 'delivery',
        online: true,
        pay: 'paid',
      },
    );
  // Booked: later today, then the coming days for the calendar.
  for (let i = 0; i < 5; i++) {
    const scheduledAt = momentOn(today, now + (prep + 30) * MIN, Infinity, 30);
    if (scheduledAt !== null)
      plans.push({
        status: 'placed',
        placedAt: now - int(2, 20) * 60 * MIN,
        scheduledAt,
        online: true,
      });
  }
  for (let d = 1; d <= Math.min(7, shop.days_ahead); d++) {
    const day = dayOf(now + d * DAY);
    for (let i = d <= 2 ? 5 : int(2, 3); i > 0; i--) {
      const scheduledAt = momentOn(day, -Infinity, Infinity, 30);
      if (scheduledAt !== null)
        plans.push({
          status: 'placed',
          placedAt: now - int(1, 40) * 60 * MIN,
          scheduledAt,
          online: true,
        });
    }
  }
  plans.sort((a, b) => a.placedAt - b.placedAt);

  // ---------- the rows ----------

  const orders: Row[] = [];
  const lines: Row[] = [];
  const lineOptions: Row[] = [];
  const events: Row[] = [];
  const payments: Row[] = [];
  const proofs: Row[] = [];
  const media: Row[] = [];
  const ratings: Row[] = [];
  const stamps: Row[] = [];
  const counters = new Map<string, number>();
  const balance = new Map<string, number>();
  const earnedOn = new Map<string, number>();
  const rewarded = new Set<string>();

  const stamp = (memberId: string, kind: string, delta: number, when: number, extra: Row = {}) => {
    balance.set(memberId, (balance.get(memberId) ?? 0) + delta);
    stamps.push({
      id: randomUUID(),
      tenant_id: shop.id,
      member_id: memberId,
      kind,
      delta,
      reason_category: null,
      order_id: null,
      client_key: null,
      created_at: iso(when),
      ...extra,
    });
  };
  if (card)
    for (const person of people) {
      if (card.welcome_stamps > 0)
        stamp(person.id, 'welcome', 1, person.joinedAt, { client_key: `sample-${randomUUID()}` });
      // What they had from before the app, so the cards are at different places.
      if (chance(0.6))
        stamp(
          person.id,
          'given',
          int(1, Math.max(1, card.stamps_needed - 2)),
          person.joinedAt + MIN,
          {
            reason_category: 'counter_purchase',
            client_key: `sample-${randomUUID()}`,
          },
        );
    }

  const types: Kind[] = [
    ...(shop.walk_in_on ? (['walk_in', 'walk_in'] as const) : []),
    ...(shop.pickup_on ? (['pickup', 'pickup', 'pickup'] as const) : []),
    ...(shop.delivery_on ? (['delivery', 'delivery'] as const) : []),
  ];
  const transfers = accounts.filter((a) => a.method !== 'cash' && a.method !== 'cod');

  for (const plan of plans) {
    const type = plan.type ?? pick(plan.scheduledAt ? types.filter((t) => t !== 'walk_in') : types);
    const online = plan.online ?? (type !== 'walk_in' && chance(0.8));
    const big = plan.scheduledAt !== undefined && chance(0.35);
    const id = randomUUID();
    const known = suki.filter((p) => p.joinedAt < plan.placedAt);
    const member = known.length > 0 && chance(0.65) ? favourite(known) : null;
    const finished = plan.status === 'completed';

    let subtotal = 0;
    let sort = 0;
    for (const choice of new Set(
      Array.from({ length: pick([1, 1, 2, 2, 3]) }, () => favourite(ranked)),
    )) {
      const s = favourite(choice);
      const chosen = groups
        .filter((g) => g.item_id === s.itemId)
        .flatMap((g) =>
          g.min_pick > 0
            ? (chance(0.6) ? g.options : shuffle(g.options)).slice(0, g.min_pick)
            : chance(0.25)
              ? [pick(g.options)]
              : [],
        );
      const unit = s.price + chosen.reduce((sum, o) => sum + o.price, 0);
      // A party tray order is big, five coats are not: at most about ₱6,000 a line.
      const qty = big
        ? Math.max(1, Math.min(int(4, 12), Math.floor(600_000 / Math.max(unit, 1))))
        : pick([1, 1, 1, 2, 2, 3]);
      const lineId = randomUUID();
      lines.push({
        id: lineId,
        tenant_id: shop.id,
        order_id: id,
        item_id: s.itemId,
        variant_id: s.variantId,
        name: s.name.slice(0, 80),
        variant_label: s.label,
        note: '',
        qty,
        unit_price: unit,
        line_total: unit * qty,
        is_reward: false,
        sort: sort++,
      });
      for (const o of chosen)
        lineOptions.push({
          id: randomUUID(),
          tenant_id: shop.id,
          line_id: lineId,
          option_id: o.id,
          name: o.name,
          price: o.price,
        });
      subtotal += unit * qty;
    }

    // A full card: this order uses the reward.
    let discount = 0;
    let rewardTitle: string | null = null;
    if (
      card?.status === 'on' &&
      member &&
      finished &&
      (balance.get(member.id) ?? 0) >= card.stamps_needed &&
      !(card.one_per_customer && rewarded.has(member.id)) &&
      card.reward_kind !== 'free_item'
    ) {
      rewarded.add(member.id);
      rewardTitle = card.reward_title.slice(0, 60);
      if (card.reward_kind === 'discount') discount = Math.min(subtotal, card.reward_amount ?? 0);
      stamp(member.id, 'used', -card.stamps_needed, plan.placedAt, {
        order_id: id,
        client_key: `sample-${randomUUID()}`,
      });
    }
    const fee = type === 'delivery' && fees.length > 0 ? pick(fees) : 0;
    const total = subtotal - discount + fee;

    const cashLike = type === 'delivery' ? 'cod' : 'cash';
    const cash = accounts.find((a) => a.method === cashLike);
    const transfer = transfers.length > 0 ? favourite(transfers) : undefined;
    const needsTransfer =
      plan.pay === 'pending' ||
      plan.status === 'expired' ||
      (plan.pay === 'paid' && online) ||
      plan.scheduledAt !== undefined;
    const account = transfer && (needsTransfer || !cash || chance(0.45)) ? transfer : cash;
    if (!account) throw new Error('The shop has no way to pay.');
    const byTransfer = account.method !== 'cash' && account.method !== 'cod';
    const pay: 'paid' | 'unpaid' | 'pending' =
      plan.status === 'expired'
        ? 'unpaid'
        : finished
          ? 'paid'
          : byTransfer
            ? (plan.pay ?? 'paid')
            : plan.pay === 'paid' && account.method === 'cash'
              ? 'paid'
              : 'unpaid';

    const prepMs = prep * MIN;
    const due = plan.scheduledAt ?? plan.placedAt + prepMs;
    const startBy = plan.scheduledAt ? plan.scheduledAt - prepMs : plan.placedAt;

    let downpayment: number | null = null;
    if (online && plan.scheduledAt && byTransfer && pay === 'paid' && shop.downpayment_kind) {
      const value = shop.downpayment_value ?? 50;
      downpayment =
        shop.downpayment_kind === 'percent'
          ? Math.round((total * value) / 100)
          : Math.min(value, total);
      if (downpayment <= 0 || downpayment >= total) downpayment = null;
    }
    const paidAmount = pay === 'paid' ? (downpayment ?? total) : 0;
    const refunded = plan.status === 'cancelled' && paidAmount > 0;

    // The steps, spread between the start and now (or the finish).
    const steps: { status: Status; at: number }[] = [{ status: 'placed', at: plan.placedAt }];
    const flow: Status[] =
      type === 'delivery'
        ? ['preparing', 'ready', 'out_for_delivery', 'completed']
        : ['preparing', 'ready', 'completed'];
    if (plan.status === 'cancelled' || plan.status === 'expired')
      steps.push({
        status: plan.status,
        at: Math.min(now - MIN, plan.placedAt + int(8, 30) * MIN),
      });
    else {
      const path = flow.slice(0, flow.indexOf(plan.status) + 1);
      const end = finished
        ? Math.min(now - 2 * MIN, plan.placedAt + (prep + int(-4, 12)) * MIN)
        : now - MIN;
      const gap = (end - plan.placedAt) / (path.length + 1);
      path.forEach((status, i) =>
        steps.push({
          status,
          at: finished && i === path.length - 1 ? end : Math.round(plan.placedAt + gap * (i + 1)),
        }),
      );
    }
    const lastStep = steps.at(-1)?.at ?? plan.placedAt;
    for (const [i, step] of steps.entries())
      events.push({
        id: randomUUID(),
        tenant_id: shop.id,
        order_id: id,
        status: step.status,
        by: step.status === 'expired' ? 'system' : i === 0 && online ? 'customer' : 'shop',
        staff_id: step.status !== 'expired' && !(i === 0 && online) ? (owner?.id ?? null) : null,
        at: iso(step.at),
      });

    const day = dayOf(plan.placedAt);
    const orderNo = (counters.get(day) ?? 0) + 1;
    counters.set(day, orderNo);
    const reason = plan.status === 'cancelled' ? pick(CANCELS) : null;
    orders.push({
      id,
      tenant_id: shop.id,
      business_date: day,
      order_no: orderNo,
      token: randomUUID().replaceAll('-', '').slice(0, 24),
      pickup_code: code(4),
      client_key: `sample-${id}`,
      type,
      status: plan.status,
      payment_method: account.method,
      payment_status: refunded ? 'refunded' : downpayment !== null ? 'unpaid' : pay,
      payment_account_id: byTransfer ? account.id : null,
      member_id: member?.id ?? null,
      customer_name: member?.name ?? nextName(),
      customer_phone: member?.phone ?? `+63917555${int(5000, 9999)}`,
      address_line: type === 'delivery' ? pick(STREETS) : null,
      landmark: type === 'delivery' && chance(0.6) ? pick(LANDMARKS) : null,
      placed_at: iso(plan.placedAt),
      created_at: iso(plan.placedAt),
      scheduled_at: plan.scheduledAt ? iso(plan.scheduledAt) : null,
      due_at: iso(due),
      start_by: iso(startBy),
      pay_by: null,
      subtotal,
      discount,
      delivery_fee: fee,
      total,
      reward_title: rewardTitle,
      note: chance(0.18) ? pick(NOTES) : null,
      seen_at: plan.seen === false ? null : iso(Math.min(now, plan.placedAt + MIN)),
      last_step_at: iso(lastStep),
      rider_name: plan.status === 'out_for_delivery' ? 'Kuya Ben' : null,
      rider_phone: plan.status === 'out_for_delivery' ? '+639175550199' : null,
      refund_amount: refunded ? paidAmount : null,
      refund_reason: refunded ? reason : null,
      refunded_at: refunded ? iso(lastStep) : null,
      cancel_reason: reason,
      source: online ? 'storefront' : 'owner',
      paid_amount: paidAmount,
      version: 1,
      origin: 'online',
      offline_flags: [],
      downpayment,
      returned_amount: 0,
    });

    const money = (kind: 'payment' | 'give_back', when: number): Row => ({
      id: randomUUID(),
      tenant_id: shop.id,
      order_id: id,
      kind,
      cause: kind === 'give_back' ? 'cancelled' : null,
      method: account.method,
      amount: paidAmount,
      account_id: byTransfer ? account.id : null,
      by: owner ? 'staff' : 'copied',
      staff_id: owner?.id ?? null,
      at: iso(when),
    });
    if (paidAmount > 0) {
      const paidAt =
        byTransfer || !finished ? Math.min(now - MIN, plan.placedAt + 2 * MIN) : lastStep;
      payments.push(money('payment', paidAt));
      if (refunded) payments.push(money('give_back', lastStep));
    }
    if (pay === 'pending') {
      const mediaId = randomUUID();
      const slot = media.length + 1;
      media.push({
        id: mediaId,
        tenant_id: shop.id,
        kind: 'proof',
        bucket: 'proofs',
        path: `${shop.id}/proof/sample-${slot}`,
        bytes: PHOTO.byteLength,
        mime: 'image/png',
        confirmed_at: iso(now),
        created_at: iso(now),
      });
      proofs.push({
        id: randomUUID(),
        tenant_id: shop.id,
        order_id: id,
        media_id: mediaId,
        reference_no: `SAMPLE ${int(100_000, 999_999)}`,
        status: 'pending',
        created_at: iso(Math.min(now, plan.placedAt + MIN)),
      });
    }
    if (finished && online && chance(0.45))
      ratings.push({
        order_id: id,
        tenant_id: shop.id,
        stars: pick([5, 5, 5, 5, 4, 4, 3]),
        comment: pick(COMMENTS),
        created_at: iso(Math.min(now, lastStep + 30 * MIN)),
      });
    if (card?.status === 'on' && member && finished && subtotal >= card.min_order_total) {
      const key = `${member.id} ${dayOf(lastStep)}`;
      if ((earnedOn.get(key) ?? 0) < (card.max_earned === null ? 99 : 1)) {
        earnedOn.set(key, (earnedOn.get(key) ?? 0) + 1);
        stamp(member.id, 'earned', 1, lastStep, { order_id: id });
      }
    }
  }

  await insert('orders', orders);
  await insert('order_lines', lines);
  await insert('order_line_options', lineOptions);
  await insert('order_events', events);
  await db.query(
    `delete from public.media_files where tenant_id = $1 and path like $1::text || '/proof/sample-%'`,
    own,
  );
  await insert('media_files', media);
  await insert('payment_proofs', proofs);
  await insert('order_payments', payments);
  await insert('order_ratings', ratings);
  await insert('stamp_entries', stamps);
  await insert(
    'order_counters',
    [...counters].map(([business_date, last_no]) => ({
      tenant_id: shop.id,
      business_date,
      last_no,
    })),
  );
  for (const file of media) {
    const sent = await storage
      .from('proofs')
      .upload(z.string().parse(file['path']), PHOTO, { contentType: 'image/png', upsert: true });
    if (sent.error)
      throw new Error(`The sample payment photo did not upload: ${sent.error.message}`);
  }
  console.log(
    `${shop.slug}: ${orders.length} orders (${plans.filter((p) => dayOf(p.placedAt) === today).length} placed today, ` +
      `${proofs.length} payments to check), ${people.length} members, ${ratings.length} ratings, ${stamps.length} stamp entries`,
  );
}

const PHOTO = readFileSync(new URL('./sample-payment-photo.png', import.meta.url));

try {
  const slugs = env.SHOP === 'all' ? SHOPS : SHOPS.filter((s) => s === env.SHOP);
  if (slugs.length === 0) throw new Error('That is not one of the sample shops.');
  const shops = await read(
    ShopSchema,
    `select t.id, t.slug, t.is_demo, t.is_test, s.walk_in_on, s.pickup_on, s.delivery_on, s.days_ahead,
       s.prep_minutes, s.downpayment_kind, s.downpayment_value
     from public.tenants t join public.shop_settings s on s.tenant_id = t.id
     where t.slug = any($1) order by t.slug`,
    [slugs],
  );
  // Checked for all of them before the first row is touched.
  for (const shop of shops)
    if (!shop.is_demo && !shop.is_test)
      throw new Error(`${shop.slug} is not marked Demo or Test. Nothing was changed.`);
  if (shops.length === 0) throw new Error('None of the sample shops is on this database.');
  for (const shop of shops) {
    await db.query('begin');
    try {
      await fresh(shop, Date.now());
      await db.query('commit');
    } catch (error) {
      await db.query('rollback');
      throw error;
    }
  }
  console.log(`Done: ${shops.length} shops.`);
} catch (error) {
  // Postgres puts the row's values in `detail`; only the message and the constraint are safe to show.
  const constraint =
    error instanceof pg.DatabaseError ? ` (${error.table ?? ''} ${error.constraint ?? ''})` : '';
  console.error(`Stopped: ${error instanceof Error ? error.message : 'unknown'}${constraint}`);
  process.exitCode = 1;
} finally {
  await db.end();
}
