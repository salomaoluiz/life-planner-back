import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromParam, fromResponse } from '@api/activity/descriptors';
import {
  CreateSwapRequestBodyApiSchema,
  SwapAcceptOutput,
  SwapOptionsOutput,
  SwapOptionsQueryApiSchema,
  SwapRequestItemOutput,
  SwapRequestsOutput,
  SwapRequestsQueryApiSchema,
} from '@api/routine/v1/dto/routine.dto';
import { RoutineService } from '@api/routine/v1/routine.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Query = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 177: the swap requests (pass or swap, to one member or the family) and the options of a swap. Listed FIRST in the
// module so `routines/swap-requests` and `routines/swap-options` are never read as `routines/:id`.
@ApiBearerAuth('JWT')
@Controller({
  path: 'routines',
  version: '1',
})
export class RoutineSwapController {
  constructor(private readonly routineService: RoutineService) {}

  @HttpCode(HttpStatus.OK)
  @Post('swap-requests/:id/accept')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_SWAP_REQUEST,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: SwapAcceptOutput })
  async accept(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    return this.routineService.acceptSwapRequest(req.user.id, id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('swap-requests/:id/cancel')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_SWAP_REQUEST,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: SwapRequestItemOutput })
  async cancel(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    return this.routineService.cancelSwapRequest(req.user.id, id);
  }

  @HttpCode(HttpStatus.CREATED)
  @Post('swap-requests')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.ROUTINE_SWAP_REQUEST,
    idFrom: fromResponse('item.id'),
  })
  @ZodResponse({ status: 201, type: SwapRequestItemOutput })
  async create(@Request() req: Req, @Body() body: Body) {
    return this.routineService.createSwapRequest(
      req.user.id,
      validate(CreateSwapRequestBodyApiSchema, body),
    );
  }

  @Get('swap-requests')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: SwapRequestsOutput })
  async list(@Request() req: Req, @Query() query: Query) {
    return this.routineService.swapRequests(
      req.user.id,
      validate(SwapRequestsQueryApiSchema, query),
    );
  }

  @Get('swap-options')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: SwapOptionsOutput })
  async options(@Request() req: Req, @Query() query: Query) {
    return this.routineService.swapOptions(req.user.id, validate(SwapOptionsQueryApiSchema, query));
  }

  @HttpCode(HttpStatus.OK)
  // An open request that is only hidden for the member stays OPEN: nothing changed, so nothing is recorded.
  @Post('swap-requests/:id/refuse')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_SWAP_REQUEST,
    idFrom: fromParam('id'),
    skipWhen: (context) =>
      (context.response as { item?: { status?: string } } | undefined)?.item?.status === 'OPEN',
  })
  @ZodResponse({ status: 200, type: SwapRequestItemOutput })
  async refuse(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    return this.routineService.refuseSwapRequest(req.user.id, id);
  }
}
