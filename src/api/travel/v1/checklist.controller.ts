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
import { ChecklistService } from '@api/travel/v1/checklist.service';
import {
  ApplyOutput,
  ChecklistItemWriteOutput,
  ChecklistOutput,
  ChecklistQuerySchema,
  ChecklistTemplateWriteOutput,
  ItemOnlyOutput,
  ItemsWriteOutput,
} from '@api/travel/v1/dto/checklist.dto';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 155: the items of the checklist of a trip. Ticking and unticking record no activity (P11): `done_by` and
// `done_at` are on the item.
function tripGroup(context: ActivityContext) {
  return { id: context.params.id, kind: ActivityGroupKind.TRIP_CHECKLIST_ITEMS };
}

@ApiBearerAuth('JWT')
@Controller({
  path: 'travel',
  version: '1',
})
export class ChecklistController {
  constructor(private readonly checklistService: ChecklistService) {}

  @HttpCode(HttpStatus.OK)
  // A request that created several items (a template, one per traveler) is one batch entry.
  @Post('trips/:id/checklist/apply')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRIP_CHECKLIST_ITEM,
    group: tripGroup,
    idFrom: fromResponse('items.0.id'),
  })
  @ZodResponse({ status: 200, type: ApplyOutput })
  async apply(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Body) {
    return this.checklistService.apply(req.user.id, id, body);
  }

  @Delete('checklist-items/:itemId/done')
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ status: 200, type: ItemOnlyOutput })
  async clearDone(@Request() req: Req, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.checklistService.clearDone(req.user.id, itemId);
  }

  @Post('trips/:id/checklist/items')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRIP_CHECKLIST_ITEM,
    group: (context) =>
      (context.body as { perTraveler?: boolean } | undefined)?.perTraveler === true
        ? tripGroup(context)
        : undefined,
    idFrom: fromResponse('items.0.id'),
  })
  @ZodResponse({ status: 201, type: ItemsWriteOutput })
  async createItems(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
  ) {
    return this.checklistService.createItems(req.user.id, id, body);
  }

  @Delete('checklist-items/:itemId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.TRIP_CHECKLIST_ITEM,
    idFrom: fromParam('itemId'),
  })
  async deleteItem(@Request() req: Req, @Param('itemId', ParseUUIDPipe) itemId: string) {
    await this.checklistService.deleteItem(req.user.id, itemId);
  }

  @Get('trips/:id/checklist')
  @ZodResponse({ status: 200, type: ChecklistOutput })
  async get(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Query() query: Body) {
    return this.checklistService.get(req.user.id, id, validate(ChecklistQuerySchema, query));
  }

  @Post('trips/:id/checklist/save-as-template')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRIP_CHECKLIST_TEMPLATE,
    idFrom: fromResponse('template.id'),
  })
  @ZodResponse({ status: 201, type: ChecklistTemplateWriteOutput })
  async saveAsTemplate(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
  ) {
    return this.checklistService.saveAsTemplate(req.user.id, id, body);
  }

  @HttpCode(HttpStatus.OK)
  @Put('checklist-items/:itemId/done')
  @ZodResponse({ status: 200, type: ItemOnlyOutput })
  async setDone(@Request() req: Req, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.checklistService.setDone(req.user.id, itemId);
  }

  @Patch('checklist-items/:itemId')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_CHECKLIST_ITEM,
    idFrom: fromParam('itemId'),
  })
  @ZodResponse({ status: 200, type: ChecklistItemWriteOutput })
  async updateItem(
    @Request() req: Req,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: Body,
  ) {
    return this.checklistService.updateItem(req.user.id, itemId, body);
  }
}
