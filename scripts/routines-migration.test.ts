import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEFAULT_ROOM_ICON, roomPresets } from '@routine/domain/service/RoomPresets';
import { routinePresets } from '@routine/domain/service/RoutineTemplatePresets';

// Spec 173: the two migrations are additive (new types, tables and indexes only) and keep the CHECKs the rules need.
const root = join(__dirname, '..', 'prisma', 'migrations');
const base = readFileSync(join(root, '20261231100200_routines_base', 'migration.sql'), 'utf8');
const types = readFileSync(
  join(root, '20261231100100_activity_routine_types', 'migration.sql'),
  'utf8',
);

describe('spec 173 migrations', () => {
  it.each([
    ['routines_base', base],
    ['activity_routine_types', types],
  ])('SHOULD NOT contain a destructive statement in %s', (_name, sql) => {
    const code = sql
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n')
      .replace(/ON DELETE (CASCADE|SET NULL)/g, '');

    expect(code).not.toMatch(/\b(DROP|TRUNCATE|DELETE)\b/i);
  });

  it('SHOULD add the activity enum values', () => {
    expect(types).toContain(`"ActivityModule" ADD VALUE 'ROUTINE'`);
    expect(types).toContain(`"ActivityEntityType" ADD VALUE 'ROUTINE'`);
    expect(types).toContain(`"ActivityEntityType" ADD VALUE 'ROUTINE_TASK'`);
  });

  it.each([
    'routines_color_check',
    'routine_tasks_frequency_check',
    'routine_tasks_interval_limits_check',
    'routine_tasks_weekdays_check',
    'routine_tasks_time_check',
    'routine_tasks_dates_check',
    'routines_owner_name_active_key',
    'routine_tasks_routine_name_active_key',
  ])('SHOULD define %s', (name) => {
    expect(base).toContain(name);
  });

  it('SHOULD cascade tasks and assignees', () => {
    expect(base.match(/ON DELETE CASCADE/g)).toHaveLength(3);
  });
});

// Spec 174: the marks table and its own enum-value migration are additive too.
const marks = readFileSync(
  join(root, '20261231100400_routine_task_marks', 'migration.sql'),
  'utf8',
);
const markType = readFileSync(
  join(root, '20261231100300_activity_routine_mark_type', 'migration.sql'),
  'utf8',
);

describe('spec 174 migrations', () => {
  it.each([
    ['routine_task_marks', marks],
    ['activity_routine_mark_type', markType],
  ])('SHOULD NOT contain a destructive statement in %s', (_name, sql) => {
    const code = sql
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n')
      .replace(/ON DELETE (CASCADE|SET NULL)/g, '');

    expect(code).not.toMatch(/\b(DROP|TRUNCATE|DELETE)\b/i);
  });

  it('SHOULD add the activity enum value in its own migration', () => {
    expect(markType).toContain(`"ActivityEntityType" ADD VALUE 'ROUTINE_TASK_MARK'`);
  });

  it.each([
    'routine_task_marks_skip_fields_chk',
    'routine_task_marks_skip_reason_len_chk',
    'routine_task_marks_done_by_chk',
    'CREATE UNIQUE INDEX "routine_task_marks_task_id_due_date_key"',
  ])('SHOULD define %s', (name) => {
    expect(marks).toContain(name);
  });

  it('SHOULD cascade with the task AND null the user columns', () => {
    expect(marks.match(/ON DELETE CASCADE/g)).toHaveLength(1);
    expect(marks.match(/ON DELETE SET NULL/g)).toHaveLength(2);
  });
});

// Spec 175: the rotation migration is additive and keeps the CHECKs, the deferrable unique and the FK actions.
const rotation = readFileSync(
  join(root, '20261231100500_routine_task_rotation', 'migration.sql'),
  'utf8',
);

describe('spec 175 migration', () => {
  it('SHOULD NOT contain a destructive statement', () => {
    const code = rotation
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n')
      .replace(/ON DELETE (CASCADE|SET NULL)/g, '');

    expect(code).not.toMatch(/\b(DROP|TRUNCATE|DELETE)\b/i);
  });

  it.each([
    'routine_task_rotations_anchor_position_chk',
    'routine_task_rotation_members_position_chk',
    'DEFERRABLE INITIALLY DEFERRED',
  ])('SHOULD define %s', (text) => {
    expect(rotation).toContain(text);
  });

  it('SHOULD default the mode to ASSIGNEES', () => {
    expect(rotation).toContain(`NOT NULL DEFAULT 'ASSIGNEES'`);
  });

  it('SHOULD keep the mark when the turn user is deleted and cascade the member', () => {
    expect(rotation).toMatch(
      /turn_user_id_fkey"\s+FOREIGN KEY \("turn_user_id"\) REFERENCES "User"\("id"\) ON DELETE SET NULL/,
    );
    expect(rotation).toMatch(
      /members_user_id_fkey"\s+FOREIGN KEY \("user_id"\) REFERENCES "User"\("id"\) ON DELETE CASCADE/,
    );
  });
});

// Spec 176: two additive columns with their CHECKs.
const weight = readFileSync(
  join(root, '20261231100600_routine_task_weight', 'migration.sql'),
  'utf8',
);

describe('spec 176 migration', () => {
  it('SHOULD NOT contain a destructive statement', () => {
    const code = weight
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');

    expect(code).not.toMatch(/\b(DROP|TRUNCATE|DELETE|UPDATE)\b/i);
  });

  it('SHOULD define both CHECKs between 1 and 5', () => {
    expect(weight).toContain('"routine_tasks_weight_chk" CHECK ("weight" BETWEEN 1 AND 5)');
    expect(weight).toContain(
      '"routine_task_marks_weight_chk" CHECK ("weight" IS NULL OR "weight" BETWEEN 1 AND 5)',
    );
  });

  it('SHOULD default the task weight to 2 and leave the mark weight nullable without default', () => {
    expect(weight).toContain('ADD COLUMN "weight" SMALLINT NOT NULL DEFAULT 2');
    expect(weight).toContain('ADD COLUMN "weight" SMALLINT NULL,');
  });
});

// Spec 177: the swap requests, their dismissals and the turn overrides; the enum values live in their own migration.
const swapEnums = readFileSync(
  join(root, '20261231100700_routine_swap_enums', 'migration.sql'),
  'utf8',
);
const swapTables = readFileSync(
  join(root, '20261231100800_routine_swap_requests', 'migration.sql'),
  'utf8',
);

function sqlCode(sql: string): string {
  return sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
}

describe('spec 177 migrations', () => {
  it('SHOULD only add enum values in the enum migration', () => {
    const lines = sqlCode(swapEnums)
      .split('\n')
      .filter((line) => line.trim() !== '');

    expect(lines).toHaveLength(4);
    expect(lines.every((line) => line.startsWith('ALTER TYPE') && line.includes('ADD VALUE'))).toBe(
      true,
    );
    expect(swapEnums).toContain(`"NotificationType" ADD VALUE 'ROUTINE_SWAP'`);
    expect(swapEnums).toContain(`"NotificationModule" ADD VALUE 'ROUTINE'`);
    expect(swapEnums).toContain(`"ActivityEntityType" ADD VALUE 'ROUTINE_SWAP_REQUEST'`);
    expect(swapEnums).toContain(`"ActivityEntityType" ADD VALUE 'ROUTINE_TURN_OVERRIDE'`);
  });

  it('SHOULD NOT contain a destructive statement in the tables migration', () => {
    expect(sqlCode(swapTables).replace(/ON (DELETE|UPDATE) (CASCADE|SET NULL)/g, '')).not.toMatch(
      /\b(DROP|TRUNCATE|DELETE|UPDATE)\b/i,
    );
  });

  it('SHOULD create the four enums and the three tables', () => {
    for (const name of [
      'RoutineSwapKind',
      'RoutineSwapStatus',
      'RoutineSwapResolution',
      'RoutineTurnOverrideSource',
    ]) {
      expect(swapTables).toContain(`CREATE TYPE "${name}"`);
    }

    for (const name of [
      'routine_swap_requests',
      'routine_swap_request_dismissals',
      'routine_task_turn_overrides',
    ]) {
      expect(swapTables).toContain(`CREATE TABLE "${name}"`);
    }
  });

  it('SHOULD tie a SWAP to its counterpart and target with a CHECK', () => {
    expect(swapTables).toContain('"routine_swap_requests_kind_chk"');
    expect(swapTables).toContain(
      `"kind" = 'SWAP' AND "swap_task_id" IS NOT NULL AND "swap_due_date" IS NOT NULL AND "target_user_id" IS NOT NULL`,
    );
    expect(swapTables).toContain(
      `"kind" = 'PASS' AND "swap_task_id" IS NULL AND "swap_due_date" IS NULL`,
    );
  });

  it.each([
    `CREATE UNIQUE INDEX "routine_swap_requests_open_task_due_key"`,
    `ON "routine_swap_requests"("task_id", "due_date") WHERE "status" = 'OPEN'`,
    `ON "routine_swap_requests"("swap_task_id", "swap_due_date") WHERE "status" = 'OPEN'`,
    `ON "routine_swap_requests"("family_id", "status")`,
    `ON "routine_swap_requests"("target_user_id", "status")`,
  ])('SHOULD define %s', (text) => {
    expect(swapTables).toContain(text);
  });

  it('SHOULD null the user columns of requests and overrides and cascade the owner columns', () => {
    const fk = (table: string, column: string) =>
      new RegExp(
        `"${table}_${column}_fkey"\\s+FOREIGN KEY \\("${column}"\\) REFERENCES "[A-Za-z_]+"\\("id"\\) ON DELETE (CASCADE|SET NULL)`,
      );
    const action = (table: string, column: string) => swapTables.match(fk(table, column))?.[1];

    for (const column of ['requester_id', 'target_user_id', 'resolved_by_id']) {
      expect(action('routine_swap_requests', column)).toBe('SET NULL');
    }

    for (const column of ['family_id', 'task_id', 'swap_task_id']) {
      expect(action('routine_swap_requests', column)).toBe('CASCADE');
    }

    for (const column of ['previous_user_id', 'request_id', 'changed_by_id']) {
      expect(action('routine_task_turn_overrides', column)).toBe('SET NULL');
    }

    expect(action('routine_task_turn_overrides', 'user_id')).toBe('CASCADE');
    expect(action('routine_task_turn_overrides', 'task_id')).toBe('CASCADE');
    expect(action('routine_swap_request_dismissals', 'request_id')).toBe('CASCADE');
    expect(action('routine_swap_request_dismissals', 'user_id')).toBe('CASCADE');
  });
});

// Spec 180: the three notice types and the mutes table with the exact-time index.
const noticeEnums = readFileSync(
  join(root, '20261231100900_notification_routine_types', 'migration.sql'),
  'utf8',
);
const noticeMutes = readFileSync(
  join(root, '20261231101000_routine_notice_mutes', 'migration.sql'),
  'utf8',
);

describe('spec 180 migrations', () => {
  it('SHOULD only add the three notice type values in the enum migration', () => {
    const lines = sqlCode(noticeEnums)
      .split('\n')
      .filter((line) => line.trim() !== '');

    expect(lines).toHaveLength(3);
    expect(lines.every((line) => line.startsWith('ALTER TYPE "NotificationType" ADD VALUE'))).toBe(
      true,
    );

    for (const value of ['ROUTINE_REMINDER', 'ROUTINE_DAY', 'ROUTINE_ALERT']) {
      expect(noticeEnums).toContain(`ADD VALUE '${value}'`);
    }
  });

  it('SHOULD create the mutes table with its key, cascades and indexes and no destructive statement', () => {
    expect(noticeMutes).toContain('CREATE TABLE "routine_notice_mutes"');
    expect(noticeMutes).toContain('PRIMARY KEY ("routine_id", "user_id")');
    expect(noticeMutes).toContain('"routine_notice_mutes_user_id_idx"');
    expect(noticeMutes).toMatch(
      /"routine_notice_mutes_routine_id_fkey"\s+FOREIGN KEY \("routine_id"\) REFERENCES "routines"\("id"\) ON DELETE CASCADE/,
    );
    expect(noticeMutes).toMatch(
      /"routine_notice_mutes_user_id_fkey"\s+FOREIGN KEY \("user_id"\) REFERENCES "User"\("id"\) ON DELETE CASCADE/,
    );
    expect(sqlCode(noticeMutes).replace(/ON (DELETE|UPDATE) (CASCADE|SET NULL)/g, '')).not.toMatch(
      /\b(DROP|TRUNCATE|DELETE|UPDATE)\b/i,
    );
  });

  it('SHOULD define the partial index of the exact-time tasks', () => {
    expect(noticeMutes).toContain(
      `CREATE INDEX "routine_tasks_exact_time_idx" ON "routine_tasks"("time_kind", "time_of_day")`,
    );
    expect(noticeMutes).toContain(`WHERE "archived_at" IS NULL AND "time_kind" = 'EXACT'`);
  });
});

// Spec 182: one additive nullable column, no default, no backfill.
const scheduleChanged = readFileSync(
  join(root, '20261231101100_routine_task_schedule_changed_on', 'migration.sql'),
  'utf8',
);

describe('spec 182 migration', () => {
  it('SHOULD add the nullable date column without a destructive statement', () => {
    expect(scheduleChanged).toContain(
      'ALTER TABLE "routine_tasks" ADD COLUMN "schedule_changed_on" DATE;',
    );
    expect(sqlCode(scheduleChanged)).not.toMatch(/\b(DROP|TRUNCATE|DELETE|UPDATE|NOT NULL)\b/i);
  });
});

// Spec 183: the report push type, off by default (its own migration for the default and the one data append).
const reportType = readFileSync(
  join(root, '20261231101200_notification_routine_report_type', 'migration.sql'),
  'utf8',
);
const reportOff = readFileSync(
  join(root, '20261231101300_notification_routine_report_default_off', 'migration.sql'),
  'utf8',
);

describe('spec 183 migrations', () => {
  it('SHOULD add the enum value alone, without a destructive statement', () => {
    expect(sqlCode(reportType).trim()).toBe(
      `ALTER TYPE "NotificationType" ADD VALUE 'ROUTINE_REPORT';`,
    );
  });

  it('SHOULD default the column to off AND append the value idempotently to the existing rows only', () => {
    const code = sqlCode(reportOff);

    expect(code).toContain(
      `ALTER COLUMN "disabled_types" SET DEFAULT ARRAY['ROUTINE_REPORT']::"NotificationType"[]`,
    );
    expect(code).toContain(
      `SET "disabled_types" = array_append("disabled_types", 'ROUTINE_REPORT'::"NotificationType")`,
    );
    expect(code).toContain(
      `WHERE NOT ('ROUTINE_REPORT'::"NotificationType" = ANY("disabled_types"))`,
    );
    expect(code).not.toMatch(
      /\b(DROP|TRUNCATE|DELETE|RENAME)\b|ALTER\s+COLUMN\s+\S+\s+(SET\s+DATA\s+)?TYPE\b/i,
    );
    expect(code.match(/\bSET\s+"/g)).toHaveLength(1);
  });
});

// Spec 184: the templates tables and their own enum-value migration are additive (the order after the 183 migrations is part of the check).
const templates = readFileSync(
  join(root, '20261231101400_routine_templates', 'migration.sql'),
  'utf8',
);
const templateType = readFileSync(
  join(root, '20261231101500_activity_routine_template_type', 'migration.sql'),
  'utf8',
);

describe('spec 184 migrations', () => {
  it.each([
    ['routine_templates', templates],
    ['activity_routine_template_type', templateType],
  ])('SHOULD NOT contain a destructive statement in %s', (_name, sql) => {
    const code = sql
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n')
      .replace(/ON DELETE (CASCADE|SET NULL)/g, '');

    expect(code).not.toMatch(/\b(DROP|TRUNCATE|DELETE)\b/i);
  });

  it('SHOULD add the activity enum value in its own migration', () => {
    expect(templateType).toContain(`"ActivityEntityType" ADD VALUE 'ROUTINE_TEMPLATE'`);
  });

  it.each([
    'routine_templates_color_check',
    'routine_template_tasks_frequency_check',
    'routine_template_tasks_interval_limits_check',
    'routine_template_tasks_weekdays_check',
    'routine_template_tasks_time_check',
    'routine_template_tasks_weight_chk',
    'routine_template_tasks_position_check',
    'routine_templates_owner_name_key',
    'routine_template_tasks_template_name_key',
    'routine_template_tasks_template_id_position_key',
  ])('SHOULD define %s', (name) => {
    expect(templates).toContain(name);
  });

  it('SHOULD cascade the tasks and null the creator', () => {
    expect(templates.match(/ON DELETE CASCADE/g)).toHaveLength(1);
    expect(templates.match(/ON DELETE SET NULL/g)).toHaveLength(1);
  });

  it('SHOULD sort after the latest earlier migration', () => {
    const names = readdirSync(root).filter((name) => /^\d{14}_/.test(name));

    expect(names.indexOf('20261231101400_routine_templates')).toBeGreaterThan(
      names.indexOf('20261231101300_notification_routine_report_default_off'),
    );
    expect(names.indexOf('20261231101500_activity_routine_template_type')).toBeGreaterThan(
      names.indexOf('20261231101400_routine_templates'),
    );
  });
});

// Spec 184 FR 7: every preset icon exists in the seeded icon catalog.
describe('spec 184 preset icons', () => {
  const seed = readFileSync(join(root, '20261030000100_category_icons', 'migration.sql'), 'utf8');

  it('SHOULD use icons of the seeded catalog', () => {
    for (const preset of routinePresets().presets) {
      expect(seed).toContain(`('${preset.icon}',`);
    }
  });
});

// Spec 185: rooms, schedule mode, maintenance and mark note. Additive apart from the weekdays CHECK swap (no data touched).
const rooms = readFileSync(
  join(root, '20261231101600_routine_rooms_and_maintenance', 'migration.sql'),
  'utf8',
);
const roomType = readFileSync(
  join(root, '20261231101700_activity_routine_room_type', 'migration.sql'),
  'utf8',
);

describe('spec 185 migrations', () => {
  const code = (sql: string) =>
    sql
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');

  it('SHOULD only drop the two weekdays CHECK constraints and nothing else destructive', () => {
    const body = code(rooms).replace(/ON DELETE SET NULL/g, '');

    expect(body.match(/\bDROP\b/gi)).toHaveLength(2);
    expect(body.match(/DROP CONSTRAINT "routine(_template)?_tasks_weekdays_check"/g)).toHaveLength(
      2,
    );
    expect(body).not.toMatch(/\b(TRUNCATE|DELETE|RENAME)\b|ALTER\s+TYPE|ALTER\s+COLUMN/i);
    expect(code(roomType)).not.toMatch(/\b(DROP|TRUNCATE|DELETE)\b/i);
  });

  it('SHOULD add the activity enum value in its own migration', () => {
    expect(roomType).toContain(`"ActivityEntityType" ADD VALUE 'ROUTINE_ROOM'`);
  });

  it('SHOULD key the room name with immutable_unaccent', () => {
    expect(rooms).toMatch(
      /"routine_rooms_owner_name_key"[\s\S]*lower\(immutable_unaccent\("name"\)\)/,
    );
  });

  it('SHOULD let the weekdays CHECK accept a FROM_LAST_DONE week without weekdays', () => {
    expect(rooms).toContain(`"schedule_mode" = 'FROM_LAST_DONE'`);
    expect(rooms).toContain('"routine_tasks_weekdays_check"');
    expect(rooms).toContain('"routine_template_tasks_weekdays_check"');
  });

  it.each([
    'routine_rooms_color_check',
    'routine_rooms_position_check',
    'routine_tasks_schedule_mode_check',
    'routine_tasks_last_done_before_check',
    'routine_task_marks_note_check',
    'routine_template_tasks_schedule_mode_check',
  ])('SHOULD define %s', (name) => {
    expect(rooms).toContain(name);
  });

  it('SHOULD null the room of a task when the room is deleted', () => {
    expect(rooms).toMatch(/"routine_tasks_room_id_fkey"[\s\S]*ON DELETE SET NULL/);
  });

  it('SHOULD sort after the 184 migrations', () => {
    const names = readdirSync(root).filter((name) => /^\d{14}_/.test(name));

    expect(names.indexOf('20261231101600_routine_rooms_and_maintenance')).toBeGreaterThan(
      names.indexOf('20261231101500_activity_routine_template_type'),
    );
    expect(names.indexOf('20261231101700_activity_routine_room_type')).toBeGreaterThan(
      names.indexOf('20261231101600_routine_rooms_and_maintenance'),
    );
  });
});

// Spec 186: routine stock consumption. Additive: enums in their own migration, then tables, columns and CHECKs.
const stockEnums = readFileSync(
  join(root, '20261231101800_routine_stock_enums', 'migration.sql'),
  'utf8',
);
const stockTables = readFileSync(
  join(root, '20261231101900_routine_stock_consumption', 'migration.sql'),
  'utf8',
);

describe('spec 186 migrations', () => {
  const code = (sql: string) =>
    sql
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');

  it('SHOULD hold only enum statements in the enums migration', () => {
    const body = code(stockEnums);

    expect(body).toContain(`"StockMovementReason" ADD VALUE 'ROUTINE'`);
    expect(body).toContain(`"StockForecastStatus" ADD VALUE 'SCHEDULED'`);
    expect(body).toContain(`CREATE TYPE "RoutineStockMode" AS ENUM ('AUTO', 'ASK')`);
    expect(body).toContain(`CREATE TYPE "StockDemandSource" AS ENUM ('ROUTINE_TASK')`);
    expect(body).not.toMatch(/CREATE TABLE|\bDROP\b|TRUNCATE|DELETE/i);
  });

  it('SHOULD be additive in the tables migration', () => {
    const body = code(stockTables).replace(/ON DELETE (SET NULL|CASCADE)/g, '');

    expect(body).not.toMatch(/\b(DROP|TRUNCATE|DELETE|RENAME)\b|ALTER\s+TYPE|ALTER\s+COLUMN/i);
    expect(body).toContain('CREATE TABLE "routine_task_stock_items"');
    expect(body).toContain('CREATE TABLE "stock_scheduled_demands"');
  });

  it.each([
    'routine_task_stock_items_quantity_check',
    'routine_task_stock_items_position_check',
    'stock_movements_routine_ref_check',
    'stock_movements_routine_type_check',
    'stock_scheduled_demands_daily_quantity_check',
  ])('SHOULD define %s', (name) => {
    expect(stockTables).toContain(name);
  });

  it('SHOULD use TEXT ids for tasks, items and marks and UUID only for the gesture', () => {
    expect(stockTables).not.toMatch(
      /"(task_id|item_id|routine_task_id|routine_mark_id|source_id)" UUID/,
    );
    expect(stockTables).toContain('"stock_gesture_id" UUID');
  });

  it('SHOULD keep movements when a task or mark is deleted and cascade links with their task or item', () => {
    expect(stockTables).toMatch(/"stock_movements_routine_task_id_fkey"[^;]*ON DELETE SET NULL/);
    expect(stockTables).toMatch(/"stock_movements_routine_mark_id_fkey"[^;]*ON DELETE SET NULL/);
    expect(stockTables).toMatch(/"routine_task_stock_items_task_id_fkey"[^,]*ON DELETE CASCADE/);
    expect(stockTables).toMatch(/"routine_task_stock_items_item_id_fkey"[^,]*ON DELETE CASCADE/);
  });

  it('SHOULD sort after the 185 migrations', () => {
    const names = readdirSync(root).filter((name) => /^\d{14}_/.test(name));

    expect(names.indexOf('20261231101800_routine_stock_enums')).toBeGreaterThan(
      names.indexOf('20261231101700_activity_routine_room_type'),
    );
    expect(names.indexOf('20261231101900_routine_stock_consumption')).toBeGreaterThan(
      names.indexOf('20261231101800_routine_stock_enums'),
    );
  });
});

// Spec 187: routine expense links. Additive; the only DROP is the widened CHECK of stock_movements (a constraint swap).
const expenseLinks = readFileSync(
  join(root, '20261231102000_routine_expense_links', 'migration.sql'),
  'utf8',
);

describe('spec 187 migration', () => {
  const code = expenseLinks
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');

  it('SHOULD only drop the discard value CHECK and nothing else destructive', () => {
    const body = code.replace(/ON DELETE SET NULL/g, '');

    expect(body.match(/\bDROP\b/gi)).toHaveLength(1);
    expect(body.match(/DROP CONSTRAINT "stock_movements_discard_value_check"/g)).toHaveLength(1);
    expect(body).not.toMatch(
      /DROP\s+(TABLE|COLUMN|TYPE|INDEX)|\bTRUNCATE\b|\bDELETE\s+FROM\b|ALTER\s+COLUMN|\bRENAME\b|\bUPDATE\s+"/i,
    );
  });

  it('SHOULD re-add the discard CHECK allowing values on routine CONSUME', () => {
    expect(code).toMatch(
      /ADD CONSTRAINT "stock_movements_discard_value_check"[\s\S]*"type" = 'CONSUME' AND "reason" = 'ROUTINE'/,
    );
  });

  it.each([
    'financial_transactions',
    'financial_installment_plans',
    'financial_recurrences',
    'financial_splits',
  ])('SHOULD add the pair, its CHECK and TEXT FKs on %s', (table) => {
    expect(code).toContain(
      `ALTER TABLE "${table}" ADD COLUMN "routine_id" TEXT, ADD COLUMN "routine_task_id" TEXT`,
    );
    expect(code).toContain(
      `"${table}_routine_task_check" CHECK ("routine_task_id" IS NULL OR "routine_id" IS NOT NULL)`,
    );
    expect(code).toMatch(
      new RegExp(
        `"${table}_routine_id_fkey" FOREIGN KEY \\("routine_id"\\) REFERENCES "routines"\\("id"\\) ON DELETE SET NULL`,
      ),
    );
    expect(code).toMatch(
      new RegExp(
        `"${table}_routine_task_id_fkey" FOREIGN KEY \\("routine_task_id"\\) REFERENCES "routine_tasks"\\("id"\\) ON DELETE SET NULL`,
      ),
    );
  });

  it('SHOULD define the five partial indexes', () => {
    for (const name of [
      'financial_transactions_routine_idx',
      'financial_installment_plans_routine_idx',
      'financial_recurrences_routine_idx',
      'financial_splits_routine_idx',
      'financial_transactions_routine_task_idx',
    ]) {
      expect(code).toMatch(
        new RegExp(`CREATE INDEX "${name}"[^;]*WHERE "routine(_task)?_id" IS NOT NULL;`),
      );
    }
  });

  it('SHOULD define the inheritance functions and the deferred bump triggers', () => {
    for (const name of [
      'finance_inherit_routine_transaction',
      'finance_inherit_routine_occurrence',
      'finance_bump_routine',
      'finance_bump_routine_task',
      'financial_transactions_inherit_routine',
      'financial_splits_inherit_routine',
    ]) {
      expect(code).toContain(`"${name}"`);
    }
    expect(code).toMatch(
      /CONSTRAINT TRIGGER "routines_bump_finance_versions" AFTER UPDATE OR DELETE ON "routines" DEFERRABLE INITIALLY DEFERRED/,
    );
    expect(code).toMatch(
      /CONSTRAINT TRIGGER "routine_tasks_bump_finance_versions" AFTER UPDATE OR DELETE ON "routine_tasks" DEFERRABLE INITIALLY DEFERRED/,
    );
  });

  it('SHOULD copy the routine and the task from ONE source', () => {
    expect(code).toContain('INTO src FROM (');
    expect(code).toContain('ORDER BY s.pri LIMIT 1');
  });

  it('SHOULD NOT redefine the trip or booking functions nor use a uuid id', () => {
    expect(code).not.toContain('finance_inherit_trip');
    expect(code).not.toContain('finance_inherit_trip_booking');
    expect(code).not.toMatch(/"routine(_task)?_id" UUID/i);
  });

  it('SHOULD sort after the 186 migrations', () => {
    const names = readdirSync(root).filter((name) => /^\d{14}_/.test(name));

    expect(names.indexOf('20261231102000_routine_expense_links')).toBeGreaterThan(
      names.indexOf('20261231101900_routine_stock_consumption'),
    );
  });
});

// Spec 185 FR 2: every room preset icon (plus the default icon and `tools`) exists in the seeded icon catalog (058 plus the 116 stock additions).
describe('spec 185 room preset icons', () => {
  const catalog =
    readFileSync(join(root, '20261030000100_category_icons', 'migration.sql'), 'utf8') +
    readFileSync(join(root, '20261126120000_stock_catalog_appearance', 'migration.sql'), 'utf8');

  it('SHOULD use icons of the seeded catalog', () => {
    for (const icon of [...roomPresets().map((room) => room.icon), DEFAULT_ROOM_ICON, 'tools']) {
      expect(catalog).toContain(`('${icon}',`);
    }
  });
});
