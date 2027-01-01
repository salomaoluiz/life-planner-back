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
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromParam, fromResponse } from '@api/activity/descriptors';
import {
  BudgetBodySchema,
  BudgetOutput,
  BudgetQuerySchema,
  MovePreviewOutput,
  MovePreviewQuerySchema,
  SuggestionsOutput,
} from '@api/travel/v1/dto/trip-budget.dto';
import { DayQuerySchema, TripDayOutput } from '@api/travel/v1/dto/trip-day.dto';
import {
  CompareCandidatesOutput,
  CompareCandidatesQuerySchema,
  CompareOutput,
  CompareQuerySchema,
  ReportQuerySchema,
  TripReportOutput,
} from '@api/travel/v1/dto/trip-report.dto';
import {
  CandidatesQuerySchema,
  ExpensesQuerySchema,
  GuestsOutput,
  GuestSuggestionsQuerySchema,
  LinksBodySchema,
  ListQuerySchema,
  TodayQuerySchema,
  TravelModeBodySchema,
  TravelModeOutput,
  TripCandidatesOutput,
  TripExpensesOutput,
  TripItemOutput,
  TripLinkedOutput,
  TripsOutput,
  UnlinkQuerySchema,
} from '@api/travel/v1/dto/trip.dto';
import { TripBudgetService } from '@api/travel/v1/trip-budget.service';
import { TripDayService } from '@api/travel/v1/trip-day.service';
import { TripExpenseService } from '@api/travel/v1/trip-expense.service';
import { TripGeoInterceptor } from '@api/travel/v1/trip-geo.interceptor';
import { TripReportService } from '@api/travel/v1/trip-report.service';
import { TripService } from '@api/travel/v1/trip.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 143: trips of a user or a family. `guest-suggestions` is its own static path, so it never meets `trips/:id`.
@ApiBearerAuth('JWT')
@Controller({
  path: 'travel',
  version: '1',
})
export class TripController {
  constructor(
    private readonly tripService: TripService,
    private readonly tripExpenseService: TripExpenseService,
    private readonly tripBudgetService: TripBudgetService,
    private readonly tripDayService: TripDayService,
    private readonly tripReportService: TripReportService,
  ) {}

  @Post('trips')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRIP,
    idFrom: fromResponse('item.id'),
  })
  // Below the recorder, so it wraps it: the weather lookup runs after the commit (spec 158 FR 5).
  @UseInterceptors(TripGeoInterceptor)
  @ZodResponse({ status: 201, type: TripItemOutput })
  async create(@Request() req: Req, @Body() body: Body, @Query() query: Body) {
    return this.tripService.create(req.user.id, body, validate(TodayQuerySchema, query).today);
  }

  @Delete('trips/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.TRIP,
    idFrom: fromParam('id'),
  })
  async delete(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    await this.tripService.delete(req.user.id, id);
  }

  @Get('trips/:id')
  @ZodResponse({ status: 200, type: TripItemOutput })
  async get(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Query() query: Body) {
    return this.tripService.get(req.user.id, id, validate(TodayQuerySchema, query).today);
  }

  // Spec 145 FR 4: static path, before `trips/:id`.
  @Get('travel-mode')
  @ZodResponse({ status: 200, type: TravelModeOutput })
  async getTravelMode(@Request() req: Req) {
    return this.tripService.getTravelMode(req.user.id);
  }

  // Spec 145 FR 2: a personal preference, nothing is recorded in the activity history.
  @Get('guest-suggestions')
  @ZodResponse({ status: 200, type: GuestsOutput })
  async getGuestSuggestions(@Request() req: Req, @Query() query: Body) {
    const { ownerId, q } = validate(GuestSuggestionsQuerySchema, query);

    return this.tripService.getGuestSuggestions(req.user.id, ownerId, q);
  }

  @Get('trips')
  @ZodResponse({ status: 200, type: TripsOutput })
  async list(@Request() req: Req, @Query() query: Body) {
    return this.tripService.list(req.user.id, validate(ListQuerySchema, query));
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Put('trips/:id/travel-mode')
  async setTravelMode(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
  ) {
    await this.tripService.setTravelMode(
      req.user.id,
      id,
      validate(TravelModeBodySchema, body).enabled,
    );
  }

  @Patch('trips/:id')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP,
    idFrom: fromParam('id'),
  })
  @UseInterceptors(TripGeoInterceptor)
  @ZodResponse({ status: 200, type: TripItemOutput })
  async update(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
    @Query() query: Body,
  ) {
    return this.tripService.update(req.user.id, id, body, validate(TodayQuerySchema, query).today);
  }

  // Spec 148: the trip report and the comparison of 2 to 4 trips (read only, computed on read).
  @Get('compare')
  @ZodResponse({ status: 200, type: CompareOutput })
  async compare(@Request() req: Req, @Query() query: Body) {
    return this.tripReportService.compare(req.user.id, validate(CompareQuerySchema, query));
  }

  @Get('compare/candidates')
  @ZodResponse({ status: 200, type: CompareCandidatesOutput })
  async compareCandidates(@Request() req: Req, @Query() query: Body) {
    return this.tripReportService.candidates(
      req.user.id,
      validate(CompareCandidatesQuerySchema, query),
    );
  }

  @Get('trips/:id/report')
  @ZodResponse({ status: 200, type: TripReportOutput })
  async report(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Query() query: Body) {
    return this.tripReportService.report(req.user.id, id, validate(ReportQuerySchema, query));
  }

  // Spec 147: the day panel (`summary=true` keeps only the numbers the Finances banner needs).
  @Get('trips/:id/day')
  @ZodResponse({ status: 200, type: TripDayOutput })
  async day(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Query() query: Body) {
    return this.tripDayService.get(req.user.id, id, validate(DayQuerySchema, query));
  }

  // Spec 144: the trip's expenses (one page of 30, the totals per currency) and the link writes.
  @Get('trips/:id/expenses')
  @ZodResponse({ status: 200, type: TripExpensesOutput })
  async expenses(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Body,
  ) {
    return this.tripExpenseService.expenses(req.user.id, id, validate(ExpensesQuerySchema, query));
  }

  @HttpCode(HttpStatus.OK)
  @Post('trips/:id/links')
  @RecordsActivity({
    action: ActivityAction.LINK,
    entityType: ActivityEntityType.TRIP,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: TripLinkedOutput })
  async link(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Body) {
    return this.tripExpenseService.link(req.user.id, id, validate(LinksBodySchema, body).items);
  }

  @Get('trips/:id/link-candidates')
  @ZodResponse({ status: 200, type: TripCandidatesOutput })
  async linkCandidates(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Body,
  ) {
    return this.tripExpenseService.candidates(
      req.user.id,
      id,
      validate(CandidatesQuerySchema, query),
    );
  }

  @Delete('trips/:id/links/:rowId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.UNLINK,
    entityType: ActivityEntityType.TRIP,
    idFrom: fromParam('id'),
  })
  async unlink(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('rowId', ParseUUIDPipe) rowId: string,
    @Query() query: Body,
  ) {
    await this.tripExpenseService.unlink(
      req.user.id,
      id,
      rowId,
      validate(UnlinkQuerySchema, query).scope,
    );
  }

  // Spec 146: the budget of a trip (one per trip, replaced whole by `PUT`). Static `budget/*` paths never meet `:id`.
  @Get('trips/:id/budget/move-preview')
  @ZodResponse({ status: 200, type: MovePreviewOutput })
  async budgetMovePreview(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Body,
  ) {
    return this.tripBudgetService.movePreview(
      req.user.id,
      id,
      validate(MovePreviewQuerySchema, query).familyId,
    );
  }

  @Get('trips/:id/budget/suggestions')
  @ZodResponse({ status: 200, type: SuggestionsOutput })
  async budgetSuggestions(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    return this.tripBudgetService.suggestions(req.user.id, id);
  }

  @Delete('trips/:id/budget')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.TRIP_BUDGET,
    idFrom: fromParam('id'),
  })
  async deleteBudget(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    await this.tripBudgetService.remove(req.user.id, id);
  }

  @Get('trips/:id/budget')
  @ZodResponse({ status: 200, type: BudgetOutput })
  async getBudget(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Body,
  ) {
    return this.tripBudgetService.get(req.user.id, id, validate(BudgetQuerySchema, query).today);
  }

  @Put('trips/:id/budget')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_BUDGET,
    entryAction: (_context, snapshots) =>
      snapshots.before ? ActivityAction.UPDATE : ActivityAction.CREATE,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: BudgetOutput })
  async saveBudget(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
    @Query() query: Body,
  ) {
    return this.tripBudgetService.save(
      req.user.id,
      id,
      validate(BudgetBodySchema, body),
      validate(BudgetQuerySchema, query).today,
    );
  }
}
