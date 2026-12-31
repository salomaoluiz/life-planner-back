import { RoutineFrequencyKind, RoutineTemplateGroup, RoutineTimeKind } from '@routine/domain/enum';
import {
  assertTemplateName,
  assertTemplateTasks,
} from '@routine/domain/service/RoutineTemplateRules';

import { findPreset, PRESET_KEYS, routinePresets } from './index';

const COUNTS: Record<string, number> = {
  HEALTH_CHECKUPS: 4,
  HEALTH_DAILY_MEDICINE: 3,
  HOME_KITCHEN: 5,
  HOME_LAUNDRY: 4,
  HOME_WEEKLY_CLEANING: 6,
  PET_CAT: 6,
  PET_DOG: 8,
  STUDY_DAILY: 3,
  STUDY_READING: 2,
  WORKOUT_THREE_TIMES: 3,
  WORKOUT_WALK: 2,
};

describe('RoutineTemplatePresets', () => {
  it('SHOULD list the 5 groups in order in both locales', () => {
    expect(routinePresets('pt-BR').groups.map((group) => group.name)).toEqual([
      'Casa',
      'Pet',
      'Treino',
      'Saúde',
      'Estudos',
    ]);
    expect(routinePresets('en-US').groups).toEqual([
      { key: RoutineTemplateGroup.HOME, name: 'House' },
      { key: RoutineTemplateGroup.PET, name: 'Pet' },
      { key: RoutineTemplateGroup.WORKOUT, name: 'Workout' },
      { key: RoutineTemplateGroup.HEALTH, name: 'Health' },
      { key: RoutineTemplateGroup.STUDY, name: 'Study' },
    ]);
  });

  it('SHOULD have the 11 presets with their task counts', () => {
    const { presets } = routinePresets();

    expect(presets.map((preset) => preset.key)).toEqual(PRESET_KEYS);
    expect(Object.fromEntries(presets.map((preset) => [preset.key, preset.tasks.length]))).toEqual(
      COUNTS,
    );
    expect(PRESET_KEYS).toHaveLength(11);
  });

  it('SHOULD match the spot checks of the table', () => {
    const dog = findPreset('PET_DOG', 'pt-BR');
    const walk = dog?.tasks[2];

    expect(walk).toMatchObject({
      frequency: { interval: 1, kind: 'INTERVAL', unit: 'DAY' },
      name: 'Passear (manhã)',
      time: { kind: 'PERIOD', period: 'MORNING' },
      weight: 2,
    });
    expect(findPreset('HEALTH_DAILY_MEDICINE')?.tasks[0]).toMatchObject({
      time: { kind: RoutineTimeKind.EXACT, time: '08:00' },
      weight: 1,
    });
    expect(
      findPreset('PET_CAT')?.tasks.find((entry) => entry.name === 'Brush the fur')?.frequency,
    ).toEqual({ kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 2 });
    expect(findPreset('HEALTH_CHECKUPS')?.tasks[1]).toMatchObject({
      frequency: { interval: 6, unit: 'MONTH' },
      name: 'Dentist',
    });
    expect(findPreset('HOME_WEEKLY_CLEANING')?.tasks[5]).toMatchObject({
      frequency: { interval: 1, unit: 'MONTH' },
      name: 'Clean the fridge',
    });
    expect(findPreset('NOPE')).toBeUndefined();
  });

  it.each(['en-US', 'pt-BR'])('SHOULD pass the template rules in %s', (locale) => {
    for (const preset of routinePresets(locale).presets) {
      expect(assertTemplateName(preset.name)).toBe(preset.name);
      expect(assertTemplateName(preset.description === '' ? 'x' : preset.name)).toBeTruthy();
      expect(() => assertTemplateTasks(preset.tasks)).not.toThrow();
      expect(preset.tasks.every((entry) => entry.notes === null)).toBe(true);
      expect(preset.color).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it('SHOULD keep keys, frequencies, times and weights equal across locales and fall back to en-US', () => {
    function strip(locale: string) {
      return routinePresets(locale).presets.map((preset) => ({
        color: preset.color,
        icon: preset.icon,
        key: preset.key,
        tasks: preset.tasks.map(({ frequency, time, weight }) => ({ frequency, time, weight })),
      }));
    }

    expect(strip('pt-BR')).toEqual(strip('en-US'));
    expect(routinePresets('xx')).toEqual(routinePresets('en-US'));
    expect(routinePresets(undefined)).toEqual(routinePresets('en-US'));
  });
});
