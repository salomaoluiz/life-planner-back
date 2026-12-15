import { WeatherCondition } from '@travel/domain/enum';

// Spec 158 FR 16: WMO weather interpretation codes → the condition key used by the icon and the i18n text.
const FAMILIES: [number[], WeatherCondition][] = [
  [[0], WeatherCondition.CLEAR],
  [[1, 2], WeatherCondition.PARTLY_CLOUDY],
  [[3], WeatherCondition.CLOUDY],
  [[45, 48], WeatherCondition.FOG],
  [[51, 53, 55, 56, 57], WeatherCondition.DRIZZLE],
  [[61, 63, 66, 80, 81], WeatherCondition.RAIN],
  [[65, 67, 82], WeatherCondition.HEAVY_RAIN],
  [[71, 73, 75, 77, 85, 86], WeatherCondition.SNOW],
  [[95, 96, 99], WeatherCondition.THUNDERSTORM],
];

// Unknown or missing codes read as cloudy.
export function conditionFromWmo(code: null | number): WeatherCondition {
  const family = FAMILIES.find(([codes]) => code !== null && codes.includes(code));

  return family ? family[1] : WeatherCondition.CLOUDY;
}
