import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Spec 173: the two migrations are additive (new types, tables and indexes only) and keep the CHECKs the rules need.
const root = join(__dirname, '..', 'prisma', 'migrations');
const base = readFileSync(join(root, '20261231100200_routines_base', 'migration.sql'), 'utf8');
const types = readFileSync(join(root, '20261231100100_activity_routine_types', 'migration.sql'), 'utf8');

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
const marks = readFileSync(join(root, '20261231100400_routine_task_marks', 'migration.sql'), 'utf8');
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
    expect(rotation).toMatch(/turn_user_id_fkey"\s+FOREIGN KEY \("turn_user_id"\) REFERENCES "User"\("id"\) ON DELETE SET NULL/);
    expect(rotation).toMatch(/members_user_id_fkey"\s+FOREIGN KEY \("user_id"\) REFERENCES "User"\("id"\) ON DELETE CASCADE/);
  });
});

// Spec 176: two additive columns with their CHECKs.
const weight = readFileSync(join(root, '20261231100600_routine_task_weight', 'migration.sql'), 'utf8');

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
