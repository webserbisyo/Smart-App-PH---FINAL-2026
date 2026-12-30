// Copies the 7 sample shops from the staging database to the live one (decision T238, founder 2026-12-30), so
// their own addresses (kanto-smash.webserbisyo.com) open and can be printed on posters.
//
// Run only by the GitHub workflow "Copy the sample shops to live", which the founder starts and approves.
//
// Safety:
// - Staging is only read. Live is only added to: a shop whose link is already on live is left as it is.
// - All rows go in one transaction. If one fails, live stays as it was.
// - Every copied shop stays marked Demo or Test, so nothing about it goes to Meta and no money total counts it.
//   Events, alerts, phone subscriptions, sessions and PINs are not copied (SKIP).
// - The log shows counts only: never a name, an email or a row (the repository is public).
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

// Not copied: what was sent or waits to be sent, who is signed in on which phone, and what belongs to staging.
const SKIP = new Set([
  'audit_log',
  'billing_messages',
  'data_exports',
  'member_pins',
  'member_sessions',
  'notification_outbox',
  'offline_devices',
  'order_push',
  'plan_payments',
  'push_campaigns',
  'push_deliveries',
  'push_outbox',
  'push_subscriptions',
  'shop_devices',
  'signup_leads',
  'staff_pins',
  'staff_sessions',
  'support_sessions',
  'track_events',
]);

const PUBLIC_BUCKETS = new Set(['menu', 'look', 'qr', 'profile']);

const env = z
  .object({
    SOURCE_DB_URL: z.string().min(1),
    TARGET_DB_URL: z.string().min(1),
    SOURCE_SUPABASE_URL: z.url(),
    TARGET_SUPABASE_URL: z.url(),
    TARGET_SECRET_KEY: z.string().min(20),
  })
  .parse(process.env);

if (env.SOURCE_DB_URL === env.TARGET_DB_URL) throw new Error('Source and target are the same.');

type Row = Record<string, unknown>;
interface ForeignKey {
  table: string;
  columns: string[];
  target: string;
}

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

const source = await connect(env.SOURCE_DB_URL);
const target = await connect(env.TARGET_DB_URL);
const storage = createClient(env.TARGET_SUPABASE_URL, env.TARGET_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
}).storage;

const RowsSchema = z.array(z.record(z.string(), z.unknown()));
const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;

/** Every row as JSON, so each type (money, dates, lists) comes back the way Postgres wrote it. */
async function rowsOf(client: pg.Client, sql: string, params: unknown[]): Promise<Row[]> {
  const res = await client.query(
    `select coalesce(json_agg(to_jsonb(x)), '[]'::json) as rows from (${sql}) x`,
    params,
  );
  return z.array(z.object({ rows: RowsSchema })).parse(res.rows)[0]?.rows ?? [];
}

/** The columns both databases have and Postgres doesn't compute by itself. */
async function columnsOf(client: pg.Client, schema: string, table: string): Promise<string[]> {
  const res = await client.query(
    `select column_name as name from information_schema.columns
     where table_schema = $1 and table_name = $2 and is_generated = 'NEVER' order by ordinal_position`,
    [schema, table],
  );
  return z
    .array(z.object({ name: z.string() }))
    .parse(res.rows)
    .map((r) => r.name);
}

async function insert(schema: string, table: string, rows: Row[], conflict = ''): Promise<void> {
  if (rows.length === 0) return;
  const have = await columnsOf(target, schema, table);
  const known = new Set(Object.keys(rows[0] ?? {}));
  const cols = have
    .filter((c) => known.has(c))
    .map(quote)
    .join(', ');
  const name = `${schema}.${quote(table)}`;
  await target.query(
    `insert into ${name} (${cols}) overriding system value
     select ${cols} from jsonb_populate_recordset(null::${name}, $1::jsonb) ${conflict}`,
    [JSON.stringify(rows)],
  );
}

async function foreignKeys(): Promise<ForeignKey[]> {
  const res = await source.query(`
    select c.conrelid::regclass::text as "table", c.confrelid::regclass::text as target,
      (select json_agg(a.attname order by k.n) from unnest(c.conkey) with ordinality k(num, n)
        join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.num) as columns
    from pg_constraint c where c.contype = 'f' and c.connamespace = 'public'::regnamespace`);
  return z
    .array(z.object({ table: z.string(), target: z.string(), columns: z.array(z.string()) }))
    .parse(res.rows);
}

/** Parents before children, so every link in a row already has the row it points at. */
function inOrder(tables: string[], keys: ForeignKey[]): string[] {
  const left = new Set(tables);
  const done: string[] = [];
  while (left.size > 0) {
    const next = [...left].filter(
      (t) => !keys.some((k) => k.table === t && k.target !== t && left.has(k.target)),
    );
    if (next.length === 0) throw new Error(`Tables point at each other: ${[...left].join(', ')}`);
    for (const t of next) {
      left.delete(t);
      done.push(t);
    }
  }
  return done;
}

const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);

async function copyRows(slugs: string[]): Promise<void> {
  const keys = await foreignKeys();
  const tableRes = await source.query(
    `select c.table_name as name from information_schema.columns c
     join pg_tables p on p.schemaname = 'public' and p.tablename = c.table_name
     where c.table_schema = 'public' and c.column_name = 'tenant_id'`,
  );
  const tables = z
    .array(z.object({ name: z.string() }))
    .parse(tableRes.rows)
    .map((r) => r.name)
    .filter((t) => !SKIP.has(t));
  const order = inOrder(tables, keys);

  const tenants = await rowsOf(source, 'select * from public.tenants where slug = any($1)', [
    slugs,
  ]);
  const ids = tenants.map((t) => t['id']);
  for (const t of tenants) {
    if (t['is_demo'] !== true && t['is_test'] !== true)
      throw new Error(`${String(t['slug'])} is not marked Demo or Test on staging.`);
    // Live has no offline key yet (T238); a Test shop's plan must not run out while its poster is up.
    t['offline_sales'] = false;
    if (t['is_demo'] !== true) t['paid_until'] = '2027-12-31';
  }

  const data = new Map<string, Row[]>();
  for (const table of order)
    data.set(
      table,
      await rowsOf(source, `select * from public.${quote(table)} where tenant_id = any($1)`, [ids]),
    );

  // The accounts: the 7 owners and the sample members. An email that live already has keeps its live account.
  const wanted = new Set<string>();
  for (const table of ['tenant_members', 'members'])
    for (const row of data.get(table) ?? []) {
      const id = text(row['user_id']);
      if (id) wanted.add(id);
    }
  const users = await rowsOf(source, 'select * from auth.users where id = any($1)', [[...wanted]]);
  const liveUsers = await rowsOf(
    target,
    'select id, lower(email) as email from auth.users where lower(email) = any($1)',
    [users.map((u) => text(u['email'])?.toLowerCase())],
  );
  const liveByEmail = new Map(liveUsers.map((u) => [text(u['email']), text(u['id'])]));
  const userId = new Map<string, string>();
  const fresh: Row[] = [];
  for (const user of users) {
    const id = text(user['id']);
    if (!id) continue;
    const already = liveByEmail.get(text(user['email'])?.toLowerCase() ?? null);
    userId.set(id, already ?? id);
    if (already) continue;
    const meta = z.record(z.string(), z.unknown()).parse(user['raw_app_meta_data'] ?? {});
    // Never bring Super Admin rights along.
    delete meta['platform_admin'];
    fresh.push({ ...user, raw_app_meta_data: meta, is_super_admin: null });
  }
  await insert('auth', 'users', fresh);
  const identities = await rowsOf(source, 'select * from auth.identities where user_id = any($1)', [
    fresh.map((u) => u['id']),
  ]);
  await insert('auth', 'identities', identities);
  // A trigger made each profile; give it the name and phone from staging.
  await target.query('delete from public.profiles where id = any($1)', [fresh.map((u) => u['id'])]);
  await insert(
    'public',
    'profiles',
    await rowsOf(source, 'select * from public.profiles where id = any($1)', [
      fresh.map((u) => u['id']),
    ]),
  );
  console.log(`accounts: ${fresh.length} added, ${users.length - fresh.length} already on live`);

  await insert('public', 'tenants', tenants);
  for (const table of order) {
    const rows = data.get(table) ?? [];
    for (const key of keys.filter((k) => k.table === table)) {
      const last = key.columns.at(-1);
      if (!last || last === 'tenant_id') continue;
      if (key.target === 'auth.users') {
        for (const row of rows) row[last] = userId.get(text(row[last]) ?? '') ?? null;
      } else if (SKIP.has(key.target)) {
        for (const row of rows) row[last] = null;
      }
    }
    await insert('public', table, rows);
    const res = await target.query(
      `select count(*)::int as n from public.${quote(table)} where tenant_id = any($1)`,
      [ids],
    );
    const [count] = z.array(z.object({ n: z.number() })).parse(res.rows);
    if (count?.n !== rows.length) throw new Error(`${table}: ${count?.n} of ${rows.length} rows`);
    if (rows.length > 0) console.log(`${table}: ${rows.length}`);
  }
}

/** The pictures. Public ones come from staging's public links; customers' payment photos stay on staging. */
async function copyFiles(slugs: string[]): Promise<number> {
  const files = z
    .array(z.object({ bucket: z.string(), path: z.string(), mime: z.string() }))
    .parse(
      await rowsOf(
        source,
        `select f.bucket, f.path, f.mime from public.media_files f join public.tenants t on t.id = f.tenant_id
         where t.slug = any($1) and f.confirmed_at is not null and f.deleted_at is null`,
        [slugs],
      ),
    )
    .filter((f) => PUBLIC_BUCKETS.has(f.bucket));
  let failed = 0;
  let next = 0;
  const worker = async () => {
    for (let file = files[next++]; file; file = files[next++]) {
      const res = await fetch(
        `${env.SOURCE_SUPABASE_URL}/storage/v1/object/public/${file.bucket}/${file.path}`,
      );
      const sent = res.ok
        ? await storage.from(file.bucket).upload(file.path, await res.arrayBuffer(), {
            contentType: file.mime,
            cacheControl: '31536000',
            upsert: true,
          })
        : null;
      if (!sent || sent.error) failed += 1;
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  console.log(`pictures: ${files.length - failed} of ${files.length}`);
  return failed;
}

try {
  // Both keys are checked before anything is written.
  const buckets = await storage.listBuckets();
  if (buckets.error) throw new Error(`Live Storage refused the key: ${buckets.error.message}`);
  for (const bucket of PUBLIC_BUCKETS)
    if (!buckets.data.some((b) => b.name === bucket))
      throw new Error(`Live has no ${bucket} bucket.`);

  const there = await rowsOf(target, 'select slug from public.tenants where slug = any($1)', [
    SHOPS,
  ]);
  const existing = new Set(there.map((r) => text(r['slug'])));
  const missing = SHOPS.filter((s) => !existing.has(s));
  console.log(`shops to add: ${missing.join(', ') || 'none, all are on live'}`);
  if (missing.length > 0) {
    await target.query('begin');
    try {
      await copyRows(missing);
      await target.query('commit');
    } catch (error) {
      await target.query('rollback');
      throw error;
    }
  }
  // Every run sends the pictures again, so a run that stopped halfway can be finished.
  const failed = await copyFiles(SHOPS);
  if (failed > 0) throw new Error(`${failed} pictures did not copy. Run it again.`);
  console.log('Done.');
} catch (error) {
  // Postgres puts the row's values in `detail`; only the message and the constraint are safe to show.
  const constraint =
    error instanceof pg.DatabaseError ? ` (${error.table ?? ''} ${error.constraint ?? ''})` : '';
  console.error(`Stopped: ${error instanceof Error ? error.message : 'unknown'}${constraint}`);
  process.exitCode = 1;
} finally {
  await source.end();
  await target.end();
}
