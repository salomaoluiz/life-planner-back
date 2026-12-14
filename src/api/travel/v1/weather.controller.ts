import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import {
  CityCandidatesOutput,
  CityCandidatesQuerySchema,
  DestinationCityOutput,
  SetCityBodySchema,
  WeatherOutput,
  WeatherQuerySchema,
} from '@api/travel/v1/dto/weather.dto';
import { TripWeatherService } from '@api/travel/v1/trip-weather.service';
import { weatherLanguageOf } from '@api/travel/v1/weather-language';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Req = JwtPayload & Request;

// Spec 158: the weather of a trip and the city of a destination. Registered before `TripController`'s `trips/:id`
// siblings only by path shape (`trips/:id/weather`, `trips/:id/destinations/...`), so there is no clash. Choosing a city
// is a trip edit that is deliberately not recorded in the activity history (P11).
@ApiBearerAuth('JWT')
@Controller({
  path: 'travel',
  version: '1',
})
export class WeatherController {
  constructor(private readonly tripWeatherService: TripWeatherService) {}

  @Get('trips/:id/destinations/:destinationId/city-candidates')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: CityCandidatesOutput })
  async cityCandidates(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('destinationId', ParseUUIDPipe) destinationId: string,
    @Query() query: Record<string, unknown>,
    @Headers('accept-language') language?: string,
  ) {
    return this.tripWeatherService.cityCandidates(
      req.user.id,
      id,
      destinationId,
      validate(CityCandidatesQuerySchema, query),
      weatherLanguageOf(language),
    );
  }

  @Get('trips/:id/weather')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: WeatherOutput })
  async get(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Record<string, unknown>,
    @Headers('accept-language') language?: string,
  ) {
    return this.tripWeatherService.get(
      req.user.id,
      id,
      validate(WeatherQuerySchema, query),
      weatherLanguageOf(language),
    );
  }

  @Put('trips/:id/destinations/:destinationId/city')
  @ZodResponse({ status: 200, type: DestinationCityOutput })
  async setCity(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('destinationId', ParseUUIDPipe) destinationId: string,
    @Body() body: Record<string, unknown>,
    @Headers('accept-language') language?: string,
  ) {
    return this.tripWeatherService.setCity(
      req.user.id,
      id,
      destinationId,
      validate(SetCityBodySchema, body),
      weatherLanguageOf(language),
    );
  }
}
