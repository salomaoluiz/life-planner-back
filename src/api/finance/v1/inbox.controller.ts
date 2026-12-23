import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Request,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { z } from 'zod';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { DeferredJson, RecordsActivity } from '@api/activity/ActivityRecorder';
import {
  InboxCountOutput,
  InboxItemOutput,
  InboxListOutput,
  InboxUpcomingOutput,
  UpcomingInboxQuerySchema,
} from '@api/finance/v1/dto/inbox.dto';
import { OwnerIdQuerySchema, toOwnerIds } from '@api/finance/v1/finance-query';
import { InboxEtag } from '@api/finance/v1/inbox-etag';
import { InboxUpcomingService } from '@api/finance/v1/inbox-upcoming.service';
import { InboxService } from '@api/finance/v1/inbox.service';
import { TokenScope } from '@shared/infra/http/decorators/TokenScope';
import { ApiTokenAuthContext } from '@shared/infra/http/guards/types';
import { HttpResponse } from '@shared/infra/http/request-context';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

const ListInboxQuerySchema = z.object({ ownerId: OwnerIdQuerySchema });

function deferredItemId(context: { response: unknown }): string | undefined {
  if (!(context.response instanceof DeferredJson)) {
    return undefined;
  }

  const body = context.response.body as { id?: string };

  return body.id;
}

// Spec 165 §7: the "To record" inbox of the owners the caller can read. Its ETag is the inbox version, separate from
// the finance versions (inbox writes never invalidate the other finance lists). `POST /finance/inbox` is token-only
// (scope FINANCE_INBOX_CREATE, @TokenScope): a JWT never reaches it.
@ApiBearerAuth('JWT')
@Controller({
  path: 'finance/inbox',
  version: '1',
})
@InboxEtag()
export class InboxController {
  constructor(
    private readonly inboxService: InboxService,
    private readonly inboxUpcomingService: InboxUpcomingService,
  ) {}

  @Get('count')
  @ZodResponse({ status: 200, type: InboxCountOutput })
  async count(@Request() req: JwtPayload & Request, @Query() query: Record<string, unknown>) {
    const { ownerId } = validate(ListInboxQuerySchema, query);

    return this.inboxService.count(req.user.id, toOwnerIds(ownerId));
  }

  // 201 with the new item, 200 when it duplicates an item of the last 2 minutes (FR 28). The activity entry is
  // recorded only for a new item; the token name lives in the INBOX_ITEM snapshot (fields.tokenName / sources).
  @Post()
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.INBOX_ITEM,
    idFrom: deferredItemId,
    skipWhen: (context) =>
      context.response instanceof DeferredJson && context.response.status === 200,
  })
  @TokenScope('FINANCE_INBOX_CREATE')
  async createExternal(
    @Request() req: { apiToken: ApiTokenAuthContext } & Request,
    @Body() body: unknown,
    @Res() response: HttpResponse,
  ): Promise<DeferredJson> {
    try {
      const result = await this.inboxService.createExternal(req.apiToken, body);

      return new DeferredJson(result.duplicate ? 200 : 201, {
        id: result.id,
        message: result.message,
      });
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === HttpStatus.TOO_MANY_REQUESTS) {
        const payload = error.getResponse() as { retryAfterSeconds?: number };

        if (payload.retryAfterSeconds !== undefined) {
          response.setHeader('Retry-After', String(payload.retryAfterSeconds));
        }
      }

      throw error;
    }
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/discard')
  @RecordsActivity({ action: ActivityAction.UPDATE, entityType: ActivityEntityType.INBOX_ITEM })
  @ZodResponse({ status: 200, type: InboxItemOutput })
  async discard(@Request() req: JwtPayload & Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.inboxService.discard(req.user.id, id);
  }

  @Get()
  @ZodResponse({ status: 200, type: InboxListOutput })
  async findAll(@Request() req: JwtPayload & Request, @Query() query: Record<string, unknown>) {
    const { ownerId } = validate(ListInboxQuerySchema, query);

    return this.inboxService.findAll(req.user.id, toOwnerIds(ownerId));
  }

  // Spec 172: declared before any `:id` route. The payload-hash ETag of the controller covers it.
  @Get('upcoming')
  @ZodResponse({ status: 200, type: InboxUpcomingOutput })
  async findUpcoming(
    @Request() req: JwtPayload & Request,
    @Query() query: Record<string, unknown>,
  ) {
    return this.inboxUpcomingService.findAll(
      req.user.id,
      validate(UpcomingInboxQuerySchema, query),
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/restore')
  @RecordsActivity({ action: ActivityAction.UPDATE, entityType: ActivityEntityType.INBOX_ITEM })
  @ZodResponse({ status: 200, type: InboxItemOutput })
  async restore(@Request() req: JwtPayload & Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.inboxService.restore(req.user.id, id);
  }
}
