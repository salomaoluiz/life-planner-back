import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromParam, fromResponse } from '@api/activity/descriptors';
import {
  DayOrderOutput,
  ItemMoveOutput,
  ItineraryDayOutput,
  ItineraryItemWriteOutput,
  ItineraryOutput,
  ItineraryQuerySchema,
} from '@api/travel/v1/dto/itinerary.dto';
import { ItineraryService } from '@api/travel/v1/itinerary.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 150: the day-by-day itinerary of a trip. Static paths (`itinerary-items`) never meet `trips/:id`.
@ApiBearerAuth('JWT')
@Controller({
  path: 'travel',
  version: '1',
})
export class ItineraryController {
  constructor(private readonly itineraryService: ItineraryService) {}

  @Post('trips/:id/itinerary/items')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRIP_ITINERARY_ITEM,
    idFrom: fromResponse('item.id'),
  })
  @ZodResponse({ status: 201, type: ItineraryItemWriteOutput })
  async createItem(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
  ) {
    return this.itineraryService.createItem(req.user.id, id, body);
  }

  @Delete('itinerary-items/:itemId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.TRIP_ITINERARY_ITEM,
    idFrom: fromParam('itemId'),
  })
  async deleteItem(@Request() req: Req, @Param('itemId', ParseUUIDPipe) itemId: string) {
    await this.itineraryService.deleteItem(req.user.id, itemId);
  }

  @Get('trips/:id/itinerary')
  @ZodResponse({ status: 200, type: ItineraryOutput })
  async getItinerary(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Body,
  ) {
    const { summary, today } = validate(ItineraryQuerySchema, query);

    return this.itineraryService.getItinerary(req.user.id, id, summary ?? false, today);
  }

  // A reorder inside the same day records nothing (FR 24).
  @Put('trips/:id/itinerary/days/:date/order')
  @ZodResponse({ status: 200, type: DayOrderOutput })
  async reorderDay(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('date') date: string,
    @Body() body: Body,
  ) {
    return this.itineraryService.reorderDay(req.user.id, id, date, body);
  }

  // Clearing both fields answers an empty object and records nothing (the row is gone).
  @Put('trips/:id/itinerary/days/:date')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_ITINERARY_DAY,
    idFrom: fromResponse('day.id'),
  })
  @ZodResponse({ status: 200, type: ItineraryDayOutput })
  async setDay(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('date') date: string,
    @Body() body: Body,
  ) {
    return this.itineraryService.setDay(req.user.id, id, date, body);
  }

  @Patch('itinerary-items/:itemId')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_ITINERARY_ITEM,
    idFrom: fromParam('itemId'),
  })
  @ZodResponse({ status: 200, type: ItemMoveOutput })
  async updateItem(
    @Request() req: Req,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: Body,
  ) {
    return this.itineraryService.updateItem(req.user.id, itemId, body);
  }
}
