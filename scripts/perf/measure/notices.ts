import { Client } from 'pg';

import type { SeedManifest } from '../seed/manifest';

// The perf user owns a fixed set of notices (fix-10): a real daily summary grows with the seeded stock and the days
// the local API has been running, which made the `GET /notifications` payload depend on the calendar.
export const FIXED_SUMMARIES = 3;
export const FIXED_ITEMS_PER_SUMMARY = 20;
export const FIXED_NOTICES = FIXED_SUMMARIES + 1;
export const FIXED_NOTICE_ITEMS = FIXED_SUMMARIES * FIXED_ITEMS_PER_SUMMARY + 1;

export interface Queryable {
  query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

// Deletes only the notices of the manifest's base user (their items cascade) and recreates the fixed set.
export async function restoreNotices(
  db: Queryable,
  userId: string,
  manifest: Pick<SeedManifest, 'userId'>,
): Promise<void> {
  if (!userId || userId !== manifest.userId) {
    throw new Error('perf notices restore refused: the user is not the seeded base user');
  }
  await db.query('DELETE FROM notifications WHERE user_id = $1', [userId]);
  for (let day = 0; day < FIXED_NOTICES; day += 1) {
    const urgent = day === FIXED_SUMMARIES;
    const count = urgent ? 1 : FIXED_ITEMS_PER_SUMMARY;
    const { rows } = await db.query(
      `INSERT INTO notifications (id, user_id, kind, local_date, title, body, created_at)
       VALUES (gen_random_uuid()::text, $1, $2::"NotificationKind", current_date - $3::int, $4, $5,
               now() - ($3::int * interval '1 day'))
       RETURNING id`,
      [userId, urgent ? 'URGENT' : 'SUMMARY', day, `Perf notice ${day}`, 'Perf fixed notice'],
    );
    await db.query(
      `INSERT INTO notification_items (id, notification_id, user_id, type, module, state, source_id, owner, owner_id,
                                       due_date, dedupe_key, snapshot, route, position)
       SELECT gen_random_uuid()::text, $1, $2, 'STOCK_EXPIRING', 'STOCK', 'UPCOMING', 'perf-' || $3::text || '-' || n,
              'USER', $2, current_date + 1, 'perf-' || $3::text || '-' || n,
              jsonb_build_object('description', 'Perf item ' || n), '/stock', n
       FROM generate_series(1, $4::int) AS n`,
      [rows[0].id, userId, day, count],
    );
  }
}

// Same as the seed fingerprint: a notice set that is not the fixed one makes the numbers meaningless.
export async function verifyNotices(db: Queryable, userId: string): Promise<void> {
  const { rows } = await db.query(
    `SELECT (SELECT count(*) FROM notifications WHERE user_id = $1)::int AS notices,
            (SELECT count(*) FROM notification_items WHERE user_id = $1)::int AS items`,
    [userId],
  );
  const { items, notices } = rows[0] as { items: number; notices: number };
  if (notices !== FIXED_NOTICES) {
    throw new Error(
      `perf dataset drifted (notices: expected ${FIXED_NOTICES}, found ${notices}): the tick job refilled them`,
    );
  }
  if (items !== FIXED_NOTICE_ITEMS) {
    throw new Error(
      `perf dataset drifted (noticeItems: expected ${FIXED_NOTICE_ITEMS}, found ${items}): the tick job refilled them`,
    );
  }
}

// Restores the fixed set right before a measurement and checks it again with `verifyAfterRun`.
export async function withPerfDb<T>(run: (db: Queryable) => Promise<T>): Promise<T> {
  const client = new Client({
    database: process.env.DB_NAME,
    host: process.env.DB_HOST,
    password: process.env.DB_PASSWORD,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
  });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}
