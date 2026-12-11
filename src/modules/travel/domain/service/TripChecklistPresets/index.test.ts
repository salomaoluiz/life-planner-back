import { TripChecklistGroup } from '@travel/domain/enum';

import { getPreset, PRESET_KEYS, suggestPreset } from './index';

describe('getPreset', () => {
  it('SHOULD list the 10 international items with their group, days and per-traveler flag', () => {
    const preset = getPreset('INTERNATIONAL', 'en-US');

    expect(preset.name).toBe('International');
    expect(preset.items).toHaveLength(10);
    expect(preset.items[0]).toEqual({
      daysBefore: 90,
      group: TripChecklistGroup.DOCUMENTS,
      perTraveler: true,
      title: 'Passport valid for 6 months',
    });
    expect(preset.items.filter((item) => item.perTraveler)).toHaveLength(3);
    expect(preset.items[9]).toMatchObject({ daysBefore: 1, group: TripChecklistGroup.TRANSPORT });
  });
  it('SHOULD write the titles in the requested language', () => {
    expect(getPreset('DOMESTIC', 'pt-BR').items[1].title).toBe('Avisar o banco da viagem');
  });
  it('SHOULD have 4 domestic items and 4 home items ending on the departure day', () => {
    expect(getPreset('DOMESTIC', 'en-US').items).toHaveLength(4);
    expect(getPreset('HOME', 'en-US').items.map((item) => item.daysBefore)).toEqual([7, 3, 1, 0]);
  });
  it('SHOULD expose the three keys', () => {
    expect(PRESET_KEYS).toEqual(['INTERNATIONAL', 'DOMESTIC', 'HOME']);
  });
});

describe('suggestPreset', () => {
  it('SHOULD suggest INTERNATIONAL when a destination is outside Brazil', () => {
    expect(suggestPreset(['BR', 'PT'])).toBe('INTERNATIONAL');
  });
  it('SHOULD suggest DOMESTIC with only Brazilian destinations', () => {
    expect(suggestPreset(['BR', 'br'])).toBe('DOMESTIC');
  });
});
