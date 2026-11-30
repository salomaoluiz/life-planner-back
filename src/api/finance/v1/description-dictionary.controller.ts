import { Controller, Get, Request } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { DescriptionDictionaryService } from '@api/finance/v1/description-dictionary.service';
import { DescriptionDictionaryOutput } from '@api/finance/v1/dto/description-dictionary.dto';
import { FinanceEtag } from '@api/finance/v1/finance-etag';
import { JwtPayload } from '@shared/infra/jwt/types';

// Spec 129: registered BEFORE `TransactionController` so `description-dictionary` is not read as `:id` (spec 077).
// `@FinanceEtag()` answers 304 before the use case and sets `Cache-Control: private, no-cache` (spec 092).
// No `ownerId`: it covers every owner the caller can read, resolved from the token.
@ApiBearerAuth('JWT')
@Controller({
  path: 'finance/transactions/description-dictionary',
  version: '1',
})
@FinanceEtag()
export class DescriptionDictionaryController {
  constructor(private readonly descriptionDictionaryService: DescriptionDictionaryService) {}

  @Get()
  @ZodResponse({ status: 200, type: DescriptionDictionaryOutput })
  async get(@Request() req: JwtPayload & Request) {
    return this.descriptionDictionaryService.get(req.user.id);
  }
}
