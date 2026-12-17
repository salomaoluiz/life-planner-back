import {
  Controller,
  Get,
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
import { z } from 'zod';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { InboxCountOutput, InboxItemOutput, InboxListOutput } from '@api/finance/v1/dto/inbox.dto';
import { OwnerIdQuerySchema, toOwnerIds } from '@api/finance/v1/finance-query';
import { InboxEtag } from '@api/finance/v1/inbox-etag';
import { InboxService } from '@api/finance/v1/inbox.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

const ListInboxQuerySchema = z.object({ ownerId: OwnerIdQuerySchema });

// Spec 165 §7: the "To record" inbox of the owners the caller can read. Its ETag is the inbox version, separate from
// the finance versions (inbox writes never invalidate the other finance lists).
@ApiBearerAuth('JWT')
@Controller({
  path: 'finance/inbox',
  version: '1',
})
@InboxEtag()
export class InboxController {
  constructor(private readonly inboxService: InboxService) {}

  @Get('count')
  @ZodResponse({ status: 200, type: InboxCountOutput })
  async count(@Request() req: JwtPayload & Request, @Query() query: Record<string, unknown>) {
    const { ownerId } = validate(ListInboxQuerySchema, query);

    return this.inboxService.count(req.user.id, toOwnerIds(ownerId));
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

  @HttpCode(HttpStatus.OK)
  @Post(':id/restore')
  @RecordsActivity({ action: ActivityAction.UPDATE, entityType: ActivityEntityType.INBOX_ITEM })
  @ZodResponse({ status: 200, type: InboxItemOutput })
  async restore(@Request() req: JwtPayload & Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.inboxService.restore(req.user.id, id);
  }
}
