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

import { ActivityAction, ActivityEntityType, ActivityGroupKind } from '@activity/domain/enum';
import { ActivityContext, RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromParam, fromResponse } from '@api/activity/descriptors';
import {
  PackingApplyOutput,
  PackingItemOnlyOutput,
  PackingItemsWriteOutput,
  PackingItemWriteOutput,
  PackingOutput,
  PackingQuerySchema,
  PackingRenameOutput,
  PackingTemplateWriteOutput,
  PackingUnpackOutput,
} from '@api/travel/v1/dto/packing.dto';
import { PackingService } from '@api/travel/v1/packing.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 156: the packing items of a trip. Ticking, unticking and "Repack for the return" record no activity (P11):
// `packed_by` and `packed_at` are on the item.
function tripGroup(context: ActivityContext) {
  return { id: context.params.id, kind: ActivityGroupKind.TRIP_PACKING_ITEMS };
}

@ApiBearerAuth('JWT')
@Controller({
  path: 'travel',
  version: '1',
})
export class PackingController {
  constructor(private readonly packingService: PackingService) {}

  @HttpCode(HttpStatus.OK)
  // A request that created several items (a template, one per traveler) is one batch entry.
  @Post('trips/:id/packing/apply')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRIP_PACKING_ITEM,
    group: tripGroup,
    idFrom: fromResponse('items.0.id'),
  })
  @ZodResponse({ status: 200, type: PackingApplyOutput })
  async apply(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Body) {
    return this.packingService.apply(req.user.id, id, body);
  }

  @Delete('packing-items/:itemId/packed')
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ status: 200, type: PackingItemOnlyOutput })
  async clearPacked(@Request() req: Req, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.packingService.clearPacked(req.user.id, itemId);
  }

  @Post('trips/:id/packing/items')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRIP_PACKING_ITEM,
    group: (context) =>
      (context.body as { perTraveler?: boolean } | undefined)?.perTraveler === true
        ? tripGroup(context)
        : undefined,
    idFrom: fromResponse('items.0.id'),
  })
  @ZodResponse({ status: 201, type: PackingItemsWriteOutput })
  async createItems(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
  ) {
    return this.packingService.createItems(req.user.id, id, body);
  }

  @Delete('packing-items/:itemId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.TRIP_PACKING_ITEM,
    idFrom: fromParam('itemId'),
  })
  async deleteItem(@Request() req: Req, @Param('itemId', ParseUUIDPipe) itemId: string) {
    await this.packingService.deleteItem(req.user.id, itemId);
  }

  @Get('trips/:id/packing')
  @ZodResponse({ status: 200, type: PackingOutput })
  async get(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Query() query: Body) {
    return this.packingService.get(req.user.id, id, validate(PackingQuerySchema, query).summary);
  }

  @Patch('trips/:id/packing/categories')
  // The rows that changed are one batch entry; the first one stands for the entry.
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_PACKING_ITEM,
    group: tripGroup,
    idFrom: fromResponse('itemIds.0'),
  })
  @ZodResponse({ status: 200, type: PackingRenameOutput })
  async renameCategory(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
  ) {
    return this.packingService.renameCategory(req.user.id, id, body);
  }

  @Post('trips/:id/packing/save-as-template')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRIP_PACKING_TEMPLATE,
    idFrom: fromResponse('template.id'),
  })
  @ZodResponse({ status: 201, type: PackingTemplateWriteOutput })
  async saveAsTemplate(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
  ) {
    return this.packingService.saveAsTemplate(req.user.id, id, body);
  }

  @HttpCode(HttpStatus.OK)
  @Put('packing-items/:itemId/packed')
  @ZodResponse({ status: 200, type: PackingItemOnlyOutput })
  async setPacked(@Request() req: Req, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.packingService.setPacked(req.user.id, itemId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('trips/:id/packing/unpack')
  @ZodResponse({ status: 200, type: PackingUnpackOutput })
  async unpack(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Body) {
    return this.packingService.unpack(req.user.id, id, body);
  }

  @Patch('packing-items/:itemId')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_PACKING_ITEM,
    idFrom: fromParam('itemId'),
  })
  @ZodResponse({ status: 200, type: PackingItemWriteOutput })
  async updateItem(
    @Request() req: Req,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: Body,
  ) {
    return this.packingService.updateItem(req.user.id, itemId, body);
  }
}
