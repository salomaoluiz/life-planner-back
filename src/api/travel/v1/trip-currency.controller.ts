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
  Post,
  Put,
  Query,
  Request,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromParam, fromResponse } from '@api/activity/descriptors';
import {
  CountBodySchema,
  CountOutput,
  CreateWalletBodySchema,
  CurrencyQuerySchema,
  CurrencyViewOutput,
  ExchangeBackBodySchema,
  MarkWalletBodySchema,
  PlanBodySchema,
  PurchaseBodySchema,
  TripCurrencyCandidatesOutput,
} from '@api/travel/v1/dto/trip-currency.dto';
import { TripCurrencyService } from '@api/travel/v1/trip-currency.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// Spec 162: planned currency exchange and trip wallets. Static `wallets/candidates` never meets `:accountId`. Money
// data: `private, no-cache`, never `max-age`. Purchases, exchanges back and counts are finance writes: they carry the
// finance entity of what they wrote (spec 127).
@ApiBearerAuth('JWT')
@Controller({
  path: 'travel',
  version: '1',
})
export class TripCurrencyController {
  constructor(private readonly tripCurrencyService: TripCurrencyService) {}

  @Get('trips/:id/wallets/candidates')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: TripCurrencyCandidatesOutput })
  async candidates(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Body,
  ) {
    return this.tripCurrencyService.candidates(
      req.user.id,
      id,
      validate(CurrencyQuerySchema, query).today,
    );
  }

  @Header('Cache-Control', 'private, no-cache')
  @Post('trips/:id/wallets/:accountId/count')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRANSACTION,
    idFrom: fromResponse('transactionId'),
  })
  @ZodResponse({ status: 201, type: CountOutput })
  async count(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Body() body: Body,
    @Query() query: Body,
    @Res({ passthrough: true }) response: { status(code: number): unknown },
  ) {
    const result = await this.tripCurrencyService.count(
      req.user.id,
      id,
      accountId,
      validate(CountBodySchema, body),
      validate(CurrencyQuerySchema, query).today,
    );

    // FR 21: a count equal to the balance writes nothing and answers 200.
    if (result.difference === 0) {
      response.status(HttpStatus.OK);
    }

    return result;
  }

  @Header('Cache-Control', 'private, no-cache')
  @Post('trips/:id/wallets')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 201, type: CurrencyViewOutput })
  async createWallet(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
    @Query() query: Body,
  ) {
    return this.tripCurrencyService.createWallet(
      req.user.id,
      id,
      validate(CreateWalletBodySchema, body),
      validate(CurrencyQuerySchema, query).today,
    );
  }

  @Delete('trips/:id/currency/plan')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.TRIP_CURRENCY_PLAN,
    idFrom: fromParam('id'),
  })
  async deletePlan(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    await this.tripCurrencyService.deletePlan(req.user.id, id);
  }

  @Header('Cache-Control', 'private, no-cache')
  @Post('trips/:id/currency/exchange-back')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRANSFER,
    idFrom: fromResponse('createdId'),
  })
  @ZodResponse({ status: 201, type: CurrencyViewOutput })
  async exchangeBack(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
    @Query() query: Body,
  ) {
    return this.tripCurrencyService.exchangeBack(
      req.user.id,
      id,
      validate(ExchangeBackBodySchema, body),
      validate(CurrencyQuerySchema, query).today,
    );
  }

  @Get('trips/:id/currency')
  @Header('Cache-Control', 'private, no-cache')
  @ZodResponse({ status: 200, type: CurrencyViewOutput })
  async get(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Query() query: Body) {
    return this.tripCurrencyService.view(
      req.user.id,
      id,
      validate(CurrencyQuerySchema, query).today,
    );
  }

  @Header('Cache-Control', 'private, no-cache')
  @Put('trips/:id/wallets/:accountId')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: CurrencyViewOutput })
  async markWallet(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Body() body: Body,
    @Query() query: Body,
  ) {
    return this.tripCurrencyService.markWallet(
      req.user.id,
      id,
      accountId,
      validate(MarkWalletBodySchema, body).openingRate,
      validate(CurrencyQuerySchema, query).today,
    );
  }

  @Header('Cache-Control', 'private, no-cache')
  @Post('trips/:id/currency/purchases')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRANSFER,
    idFrom: fromResponse('createdId'),
  })
  @ZodResponse({ status: 201, type: CurrencyViewOutput })
  async registerPurchase(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
    @Query() query: Body,
  ) {
    return this.tripCurrencyService.registerPurchase(
      req.user.id,
      id,
      validate(PurchaseBodySchema, body),
      validate(CurrencyQuerySchema, query).today,
    );
  }

  @Header('Cache-Control', 'private, no-cache')
  @Put('trips/:id/currency/plan')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_CURRENCY_PLAN,
    entryAction: (_context, snapshots) =>
      snapshots.before ? ActivityAction.UPDATE : ActivityAction.CREATE,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: CurrencyViewOutput })
  async savePlan(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Body,
    @Query() query: Body,
  ) {
    return this.tripCurrencyService.savePlan(
      req.user.id,
      id,
      validate(PlanBodySchema, body),
      validate(CurrencyQuerySchema, query).today,
    );
  }

  @Delete('trips/:id/wallets/:accountId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP,
    idFrom: fromParam('id'),
  })
  async unmarkWallet(
    @Request() req: Req,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ) {
    await this.tripCurrencyService.unmarkWallet(req.user.id, id, accountId);
  }
}
