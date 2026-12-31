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

import { ActivityAction, ActivityEntityType, ActivityGroupKind } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromParam, fromResponse } from '@api/activity/descriptors';
import {
  MaintenanceOutput,
  RoomItemOutput,
  RoomOrderOutput,
  RoomsOutput,
} from '@api/routine/v1/dto/routine-room.dto';
import { RoutineRoomService } from '@api/routine/v1/routine-room.service';
import { JwtPayload } from '@shared/infra/jwt/types';

type Body = Record<string, unknown>;
type Query = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 185: the rooms of an owner and the maintenance list. Registered FIRST in `RoutineAPIModule`, so `routines/rooms` and
// `routines/maintenance` are never read as `routines/:id` (`rooms/order` is declared before `rooms/:roomId`).
@ApiBearerAuth('JWT')
@Controller({
  path: 'routines',
  version: '1',
})
export class RoutineRoomController {
  constructor(private readonly roomService: RoutineRoomService) {}

  @Post('rooms')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.ROUTINE_ROOM,
    idFrom: fromResponse('item.id'),
  })
  @ZodResponse({ status: 201, type: RoomItemOutput })
  async create(@Request() req: Req, @Body() body: Body) {
    return this.roomService.create(req.user.id, body);
  }

  @Get('rooms')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: RoomsOutput })
  async list(@Request() req: Req, @Query() query: Query) {
    return this.roomService.list(req.user.id, query);
  }

  @Get('maintenance')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: MaintenanceOutput })
  async maintenance(@Request() req: Req, @Query() query: Query) {
    return this.roomService.maintenance(req.user.id, query);
  }

  // One entry for the whole reorder: the group holds the rooms in order (id = the owner id), the entry's item is the first room.
  @Delete('rooms/:roomId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.ROUTINE_ROOM,
    idFrom: fromParam('roomId'),
  })
  async delete(@Request() req: Req, @Param('roomId', ParseUUIDPipe) roomId: string) {
    await this.roomService.delete(req.user.id, roomId);
  }

  @Put('rooms/order')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_ROOM,
    group: (context) => ({
      id: (context.body as Body | undefined)?.ownerId as string | undefined,
      kind: ActivityGroupKind.ROUTINE_ROOMS,
    }),
    idFrom: fromResponse('items.0.id'),
    // An owner with no rooms has nothing to reorder.
    skipWhen: (context) =>
      ((context.response as { items?: unknown[] } | undefined)?.items ?? []).length === 0,
  })
  @ZodResponse({ status: 200, type: RoomOrderOutput })
  async reorder(@Request() req: Req, @Body() body: Body) {
    return this.roomService.reorder(req.user.id, body);
  }

  @Patch('rooms/:roomId')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_ROOM,
    idFrom: fromParam('roomId'),
  })
  @ZodResponse({ status: 200, type: RoomItemOutput })
  async update(
    @Request() req: Req,
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @Body() body: Body,
  ) {
    return this.roomService.update(req.user.id, roomId, body);
  }
}
