import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Spec 092 gate: every finance table that carries an owner (or hangs from one that does) has a deferred trigger that
// bumps the owner's data version, so no write path can serve a stale 304. A new owned finance table fails here until
// a migration adds its trigger (and, if the owner is not on the table itself, a dedicated trigger function).
const root = join(__dirname, '..');
const schema = readFileSync(join(root, 'prisma/schema.prisma'), 'utf8');
const migrations = readdirSync(join(root, 'prisma/migrations'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) =>
    readFileSync(join(root, 'prisma/migrations', entry.name, 'migration.sql'), 'utf8'),
  )
  .join('\n');

// Tables whose rows are read by an owner but never change what a finance GET answers by themselves.
const EXEMPT = new Set([
  'financial_card_invoice_totals', // derived from the transactions, which are bumped
  'category_icons', // global static catalog
  'finance_owner_versions', // the version table itself
  'finance_inbox_versions', // spec 165: the inbox version table itself
  'finance_inbox_items', // spec 165: inbox reads have their own ETag trigger (finance_inbox_versions), never the finance lists
  'api_tokens', // spec 165: not finance, API token reads carry no ETag
  'stock_items', // not finance
  'stock_categories', // not finance: stock reads carry no ETag yet (spec 116 FR 36 follow-up)
  'stock_locations', // not finance, same as stock_categories
  'stock_shopping_lists', // not finance, same as stock_categories (spec 118: no stock ETag yet)
  'stock_brand_barcodes', // not finance, same as stock_categories (spec 133: no stock ETag yet)
  'stock_group_dismissals', // not finance, same as stock_categories (spec 133)
  'stock_markets', // not finance, same as stock_categories (spec 120: no stock ETag yet)
  'stock_purchases', // not finance, same as stock_categories (spec 120: no stock ETag yet)
  'activity_entries', // not finance: the history carries no ETag (spec 127), and a write of a finance row already bumps
  'notification_items', // not finance: user-scoped notices, read by their user and never by a finance GET (spec 124)
  'investment_allocation_targets', // not finance: allocation reads carry no ETag (spec 139)
  'investment_contribution_settings', // not finance: allocation reads carry no ETag (spec 139)
  'investment_analysis_groups', // not finance: matrix reads carry no ETag (spec 142)
  'investment_review_settings', // not finance: review reads carry no ETag (spec 141)
  'trips', // not finance: travel reads carry no ETag (spec 143: no money data)
  'routine_templates', // not finance: routine reads carry no ETag and a template holds no money data (spec 184)
  'routine_rooms', // not finance: routine reads carry no ETag and a room holds no money data (spec 185)
  'routine_room_lists', // not finance: routine reads carry no ETag and the seed record holds no money data (spec 185)
  'routines', // not finance: routine reads carry no ETag and hold no money data (spec 173)
  'trip_checklist_templates', // not finance: travel reads carry no ETag, and a template holds no money data (spec 155)
  'trip_packing_templates', // not finance: travel reads carry no ETag, and a template holds no money data (spec 156)
  'trip_place_categories', // not finance: travel reads carry no ETag, and a category holds no money data (spec 149)
  'investment_assets', // not finance: investment reads carry no ETag; the finance rows an operation writes are bumped
]);

function ownedFinanceTables(): string[] {
  const tables: string[] = [];

  for (const block of schema.match(/^model \w+ \{[\s\S]*?^\}/gm) ?? []) {
    const table = /@@map\("(\w+)"\)/.exec(block)?.[1];

    if (table && /^\s+owner\s+OwnerType/m.test(block) && /^\s+owner_id\s/m.test(block)) {
      tables.push(table);
    }
  }

  return tables;
}

// Join tables that point at an owned row: their owner is the owner of that row.
const JOIN_TABLES = ['financial_transaction_tags', 'financial_recurrence_tags'];

describe('owner version triggers', () => {
  it.each(ownedFinanceTables().filter((table) => !EXEMPT.has(table)))(
    'SHOULD bump the owner version on every write of %s',
    (table) => {
      const pattern = new RegExp(
        `CREATE CONSTRAINT TRIGGER "\\w+" AFTER INSERT OR UPDATE OR DELETE ON "${table}" DEFERRABLE INITIALLY DEFERRED`,
      );

      expect(migrations).toMatch(pattern);
    },
  );

  it.each(JOIN_TABLES)('SHOULD bump the owner version on every write of %s', (table) => {
    expect(migrations).toMatch(
      new RegExp(`CREATE CONSTRAINT TRIGGER "\\w+" AFTER INSERT OR UPDATE OR DELETE ON "${table}"`),
    );
  });

  it('SHOULD find the owned finance tables it expects (the scan itself works)', () => {
    expect(ownedFinanceTables()).toEqual(
      expect.arrayContaining(['financial_accounts', 'financial_transactions', 'financial_tags']),
    );
  });
});
