import { RoutineErrorCode } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { applyTemplateTasks, TemplateTaskInput } from './index';

const day = { interval: 1, kind: 'INTERVAL', unit: 'DAY' };
const any = { kind: 'ANY' };
function input(name: string, extra: Partial<TemplateTaskInput> = {}): TemplateTaskInput {
  return {
    frequency: day,
    name,
    time: any,
    ...extra,
  };
}
const base = {
  duplicates: 'FAIL' as const,
  existingNames: [] as string[],
  ownerType: OwnerType.FAMILY,
  today: '2026-12-24',
};

describe('applyTemplateTasks', () => {
  it('SHOULD start every task today with no end date, assignees or rotation', () => {
    const { writes } = applyTemplateTasks({ ...base, tasks: [input('A', { notes: ' ' })] });

    expect(writes).toEqual([
      {
        assigneeIds: [],
        endDate: null,
        frequency: { interval: 1, kind: 'INTERVAL', unit: 'DAY' },
        name: 'A',
        notes: null,
        startDate: '2026-12-24',
        time: { kind: 'ANY' },
      },
    ]);
    expect(writes[0]).not.toHaveProperty('rotation');
  });

  it('SHOULD drop a personal weight without throwing and keep the family one', () => {
    const personal = applyTemplateTasks({
      ...base,
      ownerType: OwnerType.USER,
      tasks: [input('A', { weight: 7 })],
    });
    const family = applyTemplateTasks({ ...base, tasks: [input('A', { weight: 4 })] });

    expect(personal.writes[0]).not.toHaveProperty('weight');
    expect(family.writes[0].weight).toBe(4);
    expect(() => applyTemplateTasks({ ...base, tasks: [input('A', { weight: 7 })] })).toThrow(
      expect.objectContaining({ code: RoutineErrorCode.WEIGHT_INVALID }),
    );
  });

  it('SHOULD keep a monthly interval as it is', () => {
    const { writes } = applyTemplateTasks({
      ...base,
      tasks: [input('A', { frequency: { interval: 1, kind: 'INTERVAL', unit: 'MONTH' } })],
    });

    expect(writes[0].frequency).toEqual({ interval: 1, kind: 'INTERVAL', unit: 'MONTH' });
  });

  it('SHOULD refuse a repeated name when failing and a bad frequency', () => {
    expect(() => applyTemplateTasks({ ...base, tasks: [input('A'), input('a ')] })).toThrow(
      expect.objectContaining({ code: RoutineErrorCode.TASK_NAME_TAKEN }),
    );
    expect(() =>
      applyTemplateTasks({ ...base, tasks: [input('A', { frequency: { kind: 'X' } })] }),
    ).toThrow(expect.objectContaining({ code: RoutineErrorCode.FREQUENCY_INVALID }));
  });

  it('SHOULD skip existing and repeated names when skipping, writing the first occurrence', () => {
    const { skipped, writes } = applyTemplateTasks({
      ...base,
      duplicates: 'SKIP',
      existingNames: ['Clean the bathrooms', 'DÚST'],
      tasks: [
        input('Clean the bathrooms'),
        input('Dust'),
        input('Mop'),
        input('mop'),
        input('Vacuum'),
      ],
    });

    expect(writes.map((write) => write.name)).toEqual(['Mop', 'Vacuum']);
    expect(skipped).toEqual(['Clean the bathrooms', 'Dust', 'mop']);
  });

  it('SHOULD answer nothing to add only when skipping', () => {
    expect(() =>
      applyTemplateTasks({
        ...base,
        duplicates: 'SKIP',
        existingNames: ['A'],
        tasks: [input('A')],
      }),
    ).toThrow(expect.objectContaining({ code: RoutineErrorCode.ROUTINE_TEMPLATE_NOTHING_TO_ADD }));
  });

  it('SHOULD refuse past the capacity with string details and pass at the ceiling', () => {
    const four = ['A', 'B', 'C', 'D'].map((name) => input(name));

    expect(() =>
      applyTemplateTasks({ ...base, capacity: { count: 98, limit: 100 }, tasks: four }),
    ).toThrow(
      expect.objectContaining({
        code: RoutineErrorCode.TASK_LIMIT,
        details: { adding: '4', count: '98', limit: '100' },
      }),
    );
    expect(
      applyTemplateTasks({ ...base, capacity: { count: 98, limit: 100 }, tasks: four.slice(0, 2) })
        .writes,
    ).toHaveLength(2);
  });
});
