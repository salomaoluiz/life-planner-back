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
