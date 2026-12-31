import { RoutineErrorCode } from '@routine/domain/enum';

import { assertTemplateLimit, assertTemplateName, assertTemplateTasks } from './index';

const day = { interval: 1, kind: 'INTERVAL', unit: 'DAY' };
const any = { kind: 'ANY' };
function draft(name: string, extra: Record<string, unknown> = {}) {
  return {
    frequency: day,
    name,
    time: any,
    ...extra,
  };
}

describe('RoutineTemplateRules', () => {
  describe('assertTemplateTasks', () => {
    it('SHOULD reject no task and 101 tasks', () => {
      expect(() => assertTemplateTasks([])).toThrow();
      expect(() =>
        assertTemplateTasks(Array.from({ length: 101 }, (_, index) => draft(`Task ${index}`))),
      ).toThrow();
      expect(
        assertTemplateTasks(Array.from({ length: 100 }, (_, index) => draft(`Task ${index}`))),
      ).toHaveLength(100);
    });

    it.each([
      ['Dust', 'dust '],
      ['Dust', 'DÚST'],
    ])('SHOULD collide %s and %s', (first, second) => {
      expect(() => assertTemplateTasks([draft(first), draft(second)])).toThrow(
        expect.objectContaining({ code: RoutineErrorCode.TASK_NAME_TAKEN }),
      );
    });

    it('SHOULD answer FREQUENCY_INVALID and TIME_INVALID with the 173 codes', () => {
      expect(() => assertTemplateTasks([draft('A', { frequency: { kind: 'X' } })])).toThrow(
        expect.objectContaining({ code: RoutineErrorCode.FREQUENCY_INVALID }),
      );
      expect(() => assertTemplateTasks([draft('A', { time: { kind: 'X' } })])).toThrow(
        expect.objectContaining({ code: RoutineErrorCode.TIME_INVALID }),
      );
    });

    it.each([0, 6, 2.5])('SHOULD reject the weight %s', (weight) => {
      expect(() => assertTemplateTasks([draft('A', { weight })])).toThrow(
        expect.objectContaining({ code: RoutineErrorCode.WEIGHT_INVALID }),
      );
    });

    it('SHOULD default the weight to 2, keep the order as positions and clear empty notes', () => {
      const result = assertTemplateTasks([draft('B'), draft('A', { notes: ' ', weight: 4 })]);

      expect(result.map((task) => [task.name, task.position, task.weight, task.notes])).toEqual([
        ['B', 0, 2, null],
        ['A', 1, 4, null],
      ]);
    });

    it('SHOULD reject a task name over 80 characters', () => {
      expect(() => assertTemplateTasks([draft('x'.repeat(81))])).toThrow();
    });
  });

  describe('assertTemplateName', () => {
    it('SHOULD trim and bound the name', () => {
      expect(assertTemplateName('  Mel  ')).toBe('Mel');
      expect(() => assertTemplateName('  ')).toThrow();
      expect(() => assertTemplateName('x'.repeat(61))).toThrow();
    });
  });

  describe('assertTemplateLimit', () => {
    it('SHOULD refuse the 51st template', () => {
      expect(() => assertTemplateLimit(49)).not.toThrow();
      expect(() => assertTemplateLimit(50)).toThrow(
        expect.objectContaining({
          code: RoutineErrorCode.ROUTINE_TEMPLATE_LIMIT,
          details: { limit: '50' },
        }),
      );
    });
  });
});
