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
  Query,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { z } from 'zod';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromResponse } from '@api/activity/descriptors';
import {
  CreateGoalApiSchema,
  CreateGoalBody,
  GoalDetailOutput,
  GoalDetailResponseOutput,
  GoalListOutput,
  GoalPreviewOutput,
  PreviewGoalApiSchema,
  PreviewGoalBody,
  UpdateGoalApiSchema,
  UpdateGoalBody,
} from '@api/finance/v1/dto/goal.dto';
import { FinanceEtag } from '@api/finance/v1/finance-etag';
import { OwnerIdQuerySchema, toOwnerIds } from '@api/finance/v1/finance-query';
import { GoalService } from '@api/finance/v1/goal.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

const ListQuerySchema = z.object({
  ownerId: OwnerIdQuerySchema,
  status: z.enum(['ACTIVE', 'ARCHIVED']).optional(),
});

// Spec 168 §7: savings goals. Reads carry the finance ETag (it includes the day, values move with the quotes); every
// write bumps it through the database triggers. Skip and undo of a month are the 165 discard and restore of the item.
@ApiBearerAuth('JWT')
@Controller({
  path: 'finance/goals',
  version: '1',
})
@FinanceEtag()
export class GoalController {
  constructor(private readonly goalService: GoalService) {}

  @Post()
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.GOAL,
    idFrom: fromResponse('id'),
  })
  @ZodResponse({ status: 201, type: GoalDetailOutput })
  async create(@Request() req: JwtPayload & Request, @Body() body: CreateGoalBody) {
    return this.goalService.create(req.user.id, validate(CreateGoalApiSchema, body));
  }

  @ApiNoContentResponse()
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({ action: ActivityAction.DELETE, entityType: ActivityEntityType.GOAL })
  async delete(@Request() req: JwtPayload & Request, @Param('id', ParseUUIDPipe) id: string) {
    await this.goalService.delete(req.user.id, id);
  }

  @Get()
  @ZodResponse({ status: 200, type: GoalListOutput })
  async findAll(@Request() req: JwtPayload & Request, @Query() query: Record<string, unknown>) {
    const { ownerId, status } = validate(ListQuerySchema, query);

    return this.goalService.findAll(req.user.id, { ownerIds: toOwnerIds(ownerId), status });
  }

  @Get(':id')
  @ZodResponse({ status: 200, type: GoalDetailResponseOutput })
  async findById(@Request() req: JwtPayload & Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.goalService.findById(req.user.id, id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('preview')
  @ZodResponse({ status: 200, type: GoalPreviewOutput })
  async preview(@Request() req: JwtPayload & Request, @Body() body: PreviewGoalBody) {
    return this.goalService.preview(req.user.id, validate(PreviewGoalApiSchema, body));
  }

  @Patch(':id')
  @RecordsActivity({ action: ActivityAction.UPDATE, entityType: ActivityEntityType.GOAL })
  @ZodResponse({ status: 200, type: GoalDetailOutput })
  async update(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateGoalBody,
  ) {
    return this.goalService.update(req.user.id, id, validate(UpdateGoalApiSchema, body));
  }
}
