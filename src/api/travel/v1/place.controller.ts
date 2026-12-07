import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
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
  CategoriesOutput,
  CategoriesQuerySchema,
  CategoryItemOutput,
  PlaceItemOutput,
  PlacesOutput,
  PlacesQuerySchema,
  PlaceWriteOutput,
  VisitedOutput,
  VisitedQuerySchema,
} from '@api/travel/v1/dto/place.dto';
import { TodayQuerySchema } from '@api/travel/v1/dto/trip.dto';
import { PlaceService } from '@api/travel/v1/place.service';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 149: places of a trip, the visited places across trips and the place categories. Static paths (`places`,
// `visited-places`, `place-categories`) never meet `trips/:id`.
@ApiBearerAuth('JWT')
@Controller({
  path: 'travel',
  version: '1',
})
export class PlaceController {
  constructor(private readonly placeService: PlaceService) {}

  @Delete('places/:placeId/visit')
  @HttpCode(HttpStatus.OK)
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_PLACE,
    idFrom: fromParam('placeId'),
  })
  @ZodResponse({ status: 200, type: PlaceItemOutput })
  async clearVisit(@Request() req: Req, @Param('placeId', ParseUUIDPipe) placeId: string) {
    return this.placeService.clearVisit(req.user.id, placeId);
  }

  @Post('place-categories')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRIP_PLACE_CATEGORY,
    idFrom: fromResponse('item.id'),
  })
  @ZodResponse({ status: 201, type: CategoryItemOutput })
  async createCategory(@Request() req: Req, @Body() body: Body) {
    return this.placeService.createCategory(req.user.id, body);
  }

  @Post('trips/:id/places')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRIP_PLACE,
    idFrom: fromResponse('item.id'),
  })
  @ZodResponse({ status: 201, type: PlaceWriteOutput })
  async createPlace(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
    @Headers('accept-language') language: string | undefined,
  ) {
    return this.placeService.createPlace(req.user.id, id, body, language);
  }

  @Delete('place-categories/:categoryId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.TRIP_PLACE_CATEGORY,
    idFrom: fromParam('categoryId'),
  })
  async deleteCategory(
    @Request() req: Req,
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
  ) {
    await this.placeService.deleteCategory(req.user.id, categoryId);
  }

  @Delete('places/:placeId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.TRIP_PLACE,
    idFrom: fromParam('placeId'),
  })
  async deletePlace(@Request() req: Req, @Param('placeId', ParseUUIDPipe) placeId: string) {
    await this.placeService.deletePlace(req.user.id, placeId);
  }

  @Get('place-categories')
  @ZodResponse({ status: 200, type: CategoriesOutput })
  async listCategories(
    @Request() req: Req,
    @Query() query: Body,
    @Headers('accept-language') language: string | undefined,
  ) {
    const { ownerId, ownerType } = validate(CategoriesQuerySchema, query);

    return this.placeService.listCategories(
      req.user.id,
      { ownerId, ownerType: ownerType as OwnerType },
      language,
    );
  }

  @Get('trips/:id/places')
  @ZodResponse({ status: 200, type: PlacesOutput })
  async listPlaces(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Body,
  ) {
    const { summary } = validate(PlacesQuerySchema, query);

    return this.placeService.listPlaces(
      req.user.id,
      id,
      summary ?? false,
      validate(TodayQuerySchema, query).today,
    );
  }

  @Get('visited-places')
  @ZodResponse({ status: 200, type: VisitedOutput })
  async listVisited(@Request() req: Req, @Query() query: Body) {
    return this.placeService.listVisited(req.user.id, validate(VisitedQuerySchema, query));
  }

  @Put('places/:placeId/visit')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_PLACE,
    idFrom: fromParam('placeId'),
  })
  @ZodResponse({ status: 200, type: PlaceItemOutput })
  async setVisit(
    @Request() req: Req,
    @Param('placeId', ParseUUIDPipe) placeId: string,
    @Body() body: Body,
  ) {
    return this.placeService.setVisit(req.user.id, placeId, body);
  }

  @Patch('place-categories/:categoryId')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_PLACE_CATEGORY,
    idFrom: fromParam('categoryId'),
  })
  @ZodResponse({ status: 200, type: CategoryItemOutput })
  async updateCategory(
    @Request() req: Req,
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
    @Body() body: Body,
  ) {
    return this.placeService.updateCategory(req.user.id, categoryId, body);
  }

  @Patch('places/:placeId')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_PLACE,
    idFrom: fromParam('placeId'),
  })
  @ZodResponse({ status: 200, type: PlaceWriteOutput })
  async updatePlace(
    @Request() req: Req,
    @Param('placeId', ParseUUIDPipe) placeId: string,
    @Body() body: Body,
    @Headers('accept-language') language: string | undefined,
  ) {
    return this.placeService.updatePlace(req.user.id, placeId, body, language);
  }
}
