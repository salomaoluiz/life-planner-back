import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromParam, fromResponse } from '@api/activity/descriptors';
import {
  CommentBodyApiSchema,
  CommentIdParamApiSchema,
  CommentItemOutput,
  CommentOccurrenceParamApiSchema,
  CommentReadBodyApiSchema,
  CommentThreadOutput,
} from '@api/routine/v1/dto/routine-comment.dto';
import { RoutineCommentService } from '@api/routine/v1/routine-comment.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Params = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 190: the comments of an occurrence (task + date). Listed BEFORE `RoutineController` so `routines/tasks/:taskId/occurrences/...`
// and `routines/comments/:commentId` are never read as `routines/:id`. Only the writes record history; the GET and the read state
// record nothing.
@ApiBearerAuth('JWT')
@Controller({
  path: 'routines',
  version: '1',
})
export class RoutineCommentController {
  constructor(private readonly commentService: RoutineCommentService) {}

  @HttpCode(HttpStatus.CREATED)
  @Post('tasks/:taskId/occurrences/:dueDate/comments')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.ROUTINE_OCCURRENCE_COMMENT,
    idFrom: fromResponse('item.id'),
  })
  @ZodResponse({ status: 201, type: CommentItemOutput })
  async create(@Request() req: Req, @Param() params: Params, @Body() body: Body) {
    const { dueDate, taskId } = validate(CommentOccurrenceParamApiSchema, params);

    return this.commentService.create(
      req.user.id,
      taskId,
      dueDate,
      validate(CommentBodyApiSchema, body).body,
    );
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Put('tasks/:taskId/occurrences/:dueDate/comments/read')
  async markRead(@Request() req: Req, @Param() params: Params, @Body() body: Body): Promise<void> {
    const { dueDate, taskId } = validate(CommentOccurrenceParamApiSchema, params);

    await this.commentService.markRead(
      req.user.id,
      taskId,
      dueDate,
      validate(CommentReadBodyApiSchema, body).lastReadAt,
    );
  }

  @Delete('comments/:commentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.ROUTINE_OCCURRENCE_COMMENT,
    idFrom: fromParam('commentId'),
  })
  async remove(@Request() req: Req, @Param() params: Params): Promise<void> {
    await this.commentService.remove(
      req.user.id,
      validate(CommentIdParamApiSchema, params).commentId,
    );
  }

  @Get('tasks/:taskId/occurrences/:dueDate/comments')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: CommentThreadOutput })
  async thread(@Request() req: Req, @Param() params: Params) {
    const { dueDate, taskId } = validate(CommentOccurrenceParamApiSchema, params);

    return this.commentService.thread(req.user.id, taskId, dueDate);
  }

  @HttpCode(HttpStatus.OK)
  @Patch('comments/:commentId')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_OCCURRENCE_COMMENT,
    idFrom: fromParam('commentId'),
  })
  @ZodResponse({ status: 200, type: CommentItemOutput })
  async update(@Request() req: Req, @Param() params: Params, @Body() body: Body) {
    return this.commentService.update(
      req.user.id,
      validate(CommentIdParamApiSchema, params).commentId,
      validate(CommentBodyApiSchema, body).body,
    );
  }
}
