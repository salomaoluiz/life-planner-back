import { FakeOpenMeteo } from './fake';
import { IOpenMeteo } from './types';

describe('FakeOpenMeteo', () => {
  const fake: IOpenMeteo = new FakeOpenMeteo();

  it.each([
    ['Lisboa', 'PT', 1],
    ['Santiago', 'CL', 4],
    ['Vila do Bispo', 'PT', 0],
  ])('SHOULD find the deterministic cities of %s (%s)', async (name, country, count) => {
    const cities = await fake.searchCities(name, country, 5, 'en');

    expect(cities).toHaveLength(count);
    expect(await fake.searchCities(name, country, 5, 'en')).toEqual(cities);
  });

  it('SHOULD cut the cities to the requested count', async () => {
    expect(await fake.searchCities('Santiago', 'CL', 2, 'pt')).toHaveLength(2);
  });

  it('SHOULD return 16 forecast days AND the same values twice', async () => {
    const first = await fake.getForecast(38.72, -9.14);

    expect(first.daily).toHaveLength(16);
    expect(first.hourly).toHaveLength(16 * 24);
    expect(first.timezone).toBe('Europe/Lisbon');
    expect(await fake.getForecast(38.72, -9.14)).toEqual(first);
  });

  it('SHOULD return one history day per date of the range', async () => {
    const days = await fake.getDailyHistory(38.72, -9.14, '2024-02-27', '2024-03-01');

    expect(days.map((day) => day.date)).toEqual([
      '2024-02-27',
      '2024-02-28',
      '2024-02-29',
      '2024-03-01',
    ]);
    expect(days[0].max).toBeGreaterThan(days[0].min as number);
  });
});
