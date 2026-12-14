import { WeatherCondition } from '@travel/domain/enum';

import { conditionFromWmo } from './index';

describe('conditionFromWmo', () => {
  it.each([
    [0, WeatherCondition.CLEAR],
    [1, WeatherCondition.PARTLY_CLOUDY],
    [2, WeatherCondition.PARTLY_CLOUDY],
    [3, WeatherCondition.CLOUDY],
    [45, WeatherCondition.FOG],
    [53, WeatherCondition.DRIZZLE],
    [61, WeatherCondition.RAIN],
    [63, WeatherCondition.RAIN],
    [65, WeatherCondition.HEAVY_RAIN],
    [82, WeatherCondition.HEAVY_RAIN],
    [71, WeatherCondition.SNOW],
    [86, WeatherCondition.SNOW],
    [95, WeatherCondition.THUNDERSTORM],
    [99, WeatherCondition.THUNDERSTORM],
  ])('SHOULD map WMO code %s to %s', (code, expected) => {
    expect(conditionFromWmo(code)).toBe(expected);
  });

  it.each([[null], [1234], [-1]])('SHOULD fall back to CLOUDY for the unknown code %s', (code) => {
    expect(conditionFromWmo(code)).toBe(WeatherCondition.CLOUDY);
  });
});
