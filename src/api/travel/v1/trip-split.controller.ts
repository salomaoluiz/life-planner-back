import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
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
  BulkSharesBodySchema,
  BulkSharesOutput,
  CreateGuestExpenseBodySchema,
  DeleteShareQuerySchema,
  GuestExpenseOutput,
  SetShareBodySchema,
  ShareItemOutput,
  SplitGroupsBodySchema,
  SplitItemsOutput,
  SplitItemsQuerySchema,
  SplitOutput,
  SplitQuerySchema,
  SplitSettingsBodySchema,
  UpdateGuestExpenseBodySchema,
} from '@api/travel/v1/dto/split.dto';
import { TripSplitService } from '@api/travel/v1/trip-split.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 159: the split of a trip's expenses and the expenses paid by guests. Writes of settings and groups are trip
// edits recorded on the trip; bulk changes and "back to without split" record nothing yet.
@ApiBearerAuth('JWT')
@Controller({
  path: 'travel',
  version: '1',
})
export class TripSplitController {
  constructor(private readonly tripSplitService: TripSplitService) {}

  @HttpCode(HttpStatus.OK)
  @Post('trips/:id/split/shares/bulk')
  @ZodResponse({ status: 200, type: BulkSharesOutput })
  async bulk(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Body) {
    return this.tripSplitService.bulk(req.user.id, id, validate(BulkSharesBodySchema, body));
  }

  @Post('trips/:id/guest-expenses')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRIP_GUEST_EXPENSE,
    idFrom: fromResponse('expenseId'),
  })
  @ZodResponse({ status: 201, type: GuestExpenseOutput })
  async createGuestExpense(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
  ) {
    return this.tripSplitService.createGuestExpense(
      req.user.id,
      id,
      validate(CreateGuestExpenseBodySchema, body),
    );
  }

  @Delete('guest-expenses/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.TRIP_GUEST_EXPENSE,
    idFrom: fromParam('id'),
  })
  async deleteGuestExpense(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    await this.tripSplitService.deleteGuestExpense(req.user.id, id);
  }

  @Delete('trips/:id/split/shares')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteShare(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Record<string, unknown>,
  ) {
    await this.tripSplitService.deleteShare(
      req.user.id,
      id,
      validate(DeleteShareQuerySchema, query),
    );
  }

  @Get('trips/:id/split')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: SplitOutput })
  async get(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.tripSplitService.get(
      req.user.id,
      id,
      validate(SplitQuerySchema, query).summary === true,
    );
  }

  @Get('guest-expenses/:id')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: GuestExpenseOutput })
  async getGuestExpense(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    return this.tripSplitService.getGuestExpense(req.user.id, id);
  }

  @Get('trips/:id/split/items')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: SplitItemsOutput })
  async items(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.tripSplitService.items(req.user.id, id, validate(SplitItemsQuerySchema, query));
  }

  @Put('trips/:id/split/groups')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_SPLIT_GROUP,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: SplitOutput })
  async setGroups(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Body) {
    return this.tripSplitService.setGroups(req.user.id, id, validate(SplitGroupsBodySchema, body));
  }

  @Put('trips/:id/split/settings')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: SplitOutput })
  async setSettings(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
  ) {
    return this.tripSplitService.setSettings(
      req.user.id,
      id,
      validate(SplitSettingsBodySchema, body),
    );
  }

  @Put('trips/:id/split/shares')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_EXPENSE_SHARE,
    idFrom: fromResponse('shareId'),
  })
  @ZodResponse({ status: 200, type: ShareItemOutput })
  async setShare(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Body) {
    return this.tripSplitService.setShare(req.user.id, id, validate(SetShareBodySchema, body));
  }

  @Patch('guest-expenses/:id')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_GUEST_EXPENSE,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: GuestExpenseOutput })
  async updateGuestExpense(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
  ) {
    return this.tripSplitService.updateGuestExpense(
      req.user.id,
      id,
      validate(UpdateGuestExpenseBodySchema, body),
    );
  }
}
