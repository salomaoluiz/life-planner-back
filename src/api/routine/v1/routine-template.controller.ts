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
  Res,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { ActivityAction, ActivityEntityType, ActivityGroupKind } from '@activity/domain/enum';
import { DeferredJson, RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromParam, fromResponse } from '@api/activity/descriptors';
import {
  BatchTasksOutput,
  TemplateReadOutput,
  TemplatesOutput,
  TemplateWriteOutput,
} from '@api/routine/v1/dto/routine-template.dto';
import { RoutineTemplateService } from '@api/routine/v1/routine-template.service';
import { HttpResponse } from '@shared/infra/http/request-context';
import { JwtPayload } from '@shared/infra/jwt/types';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// The id of the template of a save-as-template answer (a DeferredJson), or the one a REPLACE names (read before the write).
function savedTemplateId(context: { body: unknown; response: unknown }): string | undefined {
  if (context.response instanceof DeferredJson) {
    return (context.response.body as { template?: { id?: string } }).template?.id;
  }

  const body = context.body as { mode?: string; templateId?: string } | undefined;

  return body?.mode === 'REPLACE' ? body.templateId : undefined;
}

// Spec 184: templates of routines. Registered BEFORE `RoutineController` (module controllers list), so `routines/templates` is never read
// as `routines/:id`.
@ApiBearerAuth('JWT')
@Controller({
  path: 'routines',
  version: '1',
})
export class RoutineTemplateController {
  constructor(private readonly templateService: RoutineTemplateService) {}

  // The tasks of a template added to a routine: the repeated names are skipped, the answer lists them.
  @Post(':id/tasks/batch')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.ROUTINE_TASK,
    group: (context) => ({ id: context.params.id, kind: ActivityGroupKind.ROUTINE_TASKS }),
    idFrom: fromResponse('items.0.id'),
  })
  @ZodResponse({ status: 201, type: BatchTasksOutput })
  async batchTasks(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
  ) {
    return this.templateService.batchTasks(req.user.id, id, body);
  }

  @Delete('templates/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.ROUTINE_TEMPLATE,
    idFrom: fromParam('id'),
  })
  async delete(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    await this.templateService.delete(req.user.id, id);
  }

  @Get('templates/:id')
  @ZodResponse({ status: 200, type: TemplateReadOutput })
  async get(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    return this.templateService.get(req.user.id, id);
  }

  @Get('templates')
  @ZodResponse({ status: 200, type: TemplatesOutput })
  async list(@Request() req: Req, @Query() query: Body) {
    return this.templateService.list(req.user.id, query);
  }

  // 201 for a new template, 200 for a replace; the history entry is a CREATE or an UPDATE of the template.
  @Post(':id/save-as-template')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_TEMPLATE,
    entryAction: (context) =>
      (context.body as { mode?: string } | undefined)?.mode === 'REPLACE'
        ? ActivityAction.UPDATE
        : ActivityAction.CREATE,
    idFrom: savedTemplateId,
  })
  async saveAsTemplate(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
    // Library mode: the response is sent by the activity interceptor once the write and its entry have committed.
    @Res() response: HttpResponse,
  ): Promise<DeferredJson> {
    response.setHeader('Cache-Control', 'private, no-cache');

    return this.templateService.saveAsTemplate(req.user.id, id, body);
  }

  @Patch('templates/:id')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE_TEMPLATE,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: TemplateWriteOutput })
  async update(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Body) {
    return this.templateService.update(req.user.id, id, body);
  }
}
