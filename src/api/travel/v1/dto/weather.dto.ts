import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  TripDestinationGeoStatus,
  WeatherCityMode,
  WeatherCondition,
  WeatherDayKind,
  WeatherNoneReason,
  WeatherPeriodKey,
} from '@travel/domain/enum';

const DaySchema = z.iso.date();

// Spec 158 section 7. Units are °C, mm and km/h; nulls are left out.
export const WeatherQuerySchema = z.object({ destinationId: z.uuid().optional() });
export const CityCandidatesQuerySchema = z.object({
  q: z.string().trim().min(2).max(80).optional(),
});
export const SetCityBodySchema = z.object({
  q: z.string().trim().min(2).max(80).optional(),
  sourceId: z.number().int().positive(),
});

const PeriodSchema = z.strictObject({
  key: z.enum(WeatherPeriodKey),
  rainChance: z.number().int().optional(),
  temp: z.number().int().optional(),
});
const ForecastDaySchema = z.strictObject({
  apparentMax: z.number().int().optional(),
  condition: z.enum(WeatherCondition),
  date: DaySchema,
  destinationId: z.string(),
  kind: z.literal(WeatherDayKind.FORECAST),
  max: z.number().int(),
  min: z.number().int(),
  periods: z.array(PeriodSchema),
  precipitationMm: z.number().optional(),
  rainChance: z.number().int().optional(),
  sunrise: z.string().optional(),
  sunset: z.string().optional(),
  uvMax: z.number().int().optional(),
  windMaxKmh: z.number().int().optional(),
});
const TypicalDaySchema = z.strictObject({
  condition: z.enum(WeatherCondition),
  date: DaySchema,
  destinationId: z.string(),
  forecastFrom: DaySchema,
  kind: z.literal(WeatherDayKind.TYPICAL),
  max: z.number().int(),
  maxRange: z.tuple([z.number().int(), z.number().int()]),
  min: z.number().int(),
  precipitationMm: z.number(),
  rainChance: z.number().int(),
  sunrise: z.string().optional(),
  sunset: z.string().optional(),
  windMaxKmh: z.number().int(),
  years: z.tuple([z.number().int(), z.number().int()]),
});
const NoneDaySchema = z.strictObject({
  date: DaySchema,
  destinationId: z.string().optional(),
  kind: z.literal(WeatherDayKind.NONE),
  reason: z.enum(WeatherNoneReason),
});
const WeatherApiSchema = z.strictObject({
  cityMode: z.enum(WeatherCityMode),
  days: z.array(z.discriminatedUnion('kind', [ForecastDaySchema, TypicalDaySchema, NoneDaySchema])),
  destinations: z.array(
    z.strictObject({
      countryCode: z.string(),
      geoLabel: z.string().optional(),
      geoStatus: z.enum(TripDestinationGeoStatus),
      id: z.string(),
      name: z.string(),
    }),
  ),
  // Why the provider could not answer in this read (a lookup or a fetch failed or was refused).
  error: z.enum(['CIRCUIT_OPEN', 'DAILY_LIMIT', 'DISABLED', 'FAILED']).optional(),
  fetchedAt: z.iso.datetime().optional(),
  stale: z.boolean(),
  summaries: z.array(
    z.strictObject({
      days: z.number().int(),
      destinationId: z.string(),
      kind: z.enum([WeatherDayKind.FORECAST, WeatherDayKind.TYPICAL]),
      max: z.number().int(),
      min: z.number().int(),
      rainDays: z.number().int(),
    }),
  ),
  truncated: z.boolean(),
  unavailable: z.boolean(),
});
const CityCandidatesApiSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      elevation: z.number().optional(),
      name: z.string(),
      region: z.string().optional(),
      sourceId: z.number().int(),
      timezone: z.string(),
      typical: z
        .strictObject({ max: z.number().int(), min: z.number().int(), month: z.string() })
        .optional(),
    }),
  ),
  selectedSourceId: z.number().int().optional(),
});
const DestinationCityApiSchema = z.strictObject({
  countryCode: z.string(),
  geoLabel: z.string().optional(),
  geoStatus: z.enum(TripDestinationGeoStatus),
  id: z.string(),
  name: z.string(),
});

export type CityCandidatesApiType = z.infer<typeof CityCandidatesApiSchema>;
export type DestinationCityApiType = z.infer<typeof DestinationCityApiSchema>;
export type WeatherApiType = z.infer<typeof WeatherApiSchema>;

export class CityCandidatesOutput extends createZodDto(CityCandidatesApiSchema) {}
export class DestinationCityOutput extends createZodDto(DestinationCityApiSchema) {}
export class WeatherOutput extends createZodDto(WeatherApiSchema) {}
