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
  Query,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { ActivityAction, ActivityEntityType, ActivityGroupKind } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromParam } from '@api/activity/descriptors';
import {
  CandidatesOutput,
  CandidatesQueryApiSchema,
  ExpensesOutput,
  ExpensesQueryApiSchema,
  LinkedOutput,
  LinksBodyApiSchema,
  ScopeQueryApiSchema,
  TaskBodyApiSchema,
  UpdatedOutput,
} from '@api/routine/v1/dto/routine-expense.dto';
import { RoutineExpenseService } from '@api/routine/v1/routine-expense.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Payload = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 187: the linked expenses of a routine. Registered BEFORE `RoutineController` in `RoutineAPIModule`, so
// `routines/:id/expenses...` is never read as `routines/:id`. The writes list the rows they touched (a group of rows).
function linkedRows(context: { params: Record<string, string> }) {
  return { id: context.params.id, kind: ActivityGroupKind.ROUTINE_EXPENSE_LINKS };
}

@ApiBearerAuth('JWT')
@Controller({
  path: 'routines',
  version: '1',
})
export class RoutineExpenseController {
  constructor(private readonly expenseService: RoutineExpenseService) {}

  @Get(':id/expense-candidates')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: CandidatesOutput })
  async candidates(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Payload,
  ) {
    return this.expenseService.candidates(
      req.user.id,
      id,
      validate(CandidatesQueryApiSchema, query),
    );
  }

  @Patch(':id/expense-links/:rowId')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.ROUTINE,
    group: linkedRows,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: UpdatedOutput })
  async changeTask(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('rowId', ParseUUIDPipe) rowId: string,
    @Query() query: Payload,
    @Body() body: Payload,
  ) {
    return this.expenseService.changeTask(
      req.user.id,
      id,
      rowId,
      validate(TaskBodyApiSchema, body).taskId,
      validate(ScopeQueryApiSchema, query).scope,
    );
  }

  @Get(':id/expenses')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: ExpensesOutput })
  async expenses(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Payload,
  ) {
    return this.expenseService.expenses(req.user.id, id, validate(ExpensesQueryApiSchema, query));
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/expense-links')
  @RecordsActivity({
    action: ActivityAction.LINK,
    entityType: ActivityEntityType.ROUTINE,
    group: linkedRows,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: LinkedOutput })
  async link(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Payload) {
    return this.expenseService.link(req.user.id, id, validate(LinksBodyApiSchema, body));
  }

  @Delete(':id/expense-links/:rowId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.UNLINK,
    entityType: ActivityEntityType.ROUTINE,
    group: linkedRows,
    idFrom: fromParam('id'),
  })
  async unlink(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('rowId', ParseUUIDPipe) rowId: string,
    @Query() query: Payload,
  ) {
    await this.expenseService.unlink(
      req.user.id,
      id,
      rowId,
      validate(ScopeQueryApiSchema, query).scope,
    );
  }
}
