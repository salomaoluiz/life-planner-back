import { Controller, Get, HttpCode, HttpStatus, Param, Post, Request } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { DataSourceService } from '@api/investment/v1/data-source.service';
import {
  DataSourceParamSchema,
  DataSourcesOutput,
  DataSourceTestOutput,
} from '@api/investment/v1/dto/data-source.dto';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

// Spec 132: the free fallback of the market data. GET answers are `private, no-cache` (the global interceptor).
@ApiBearerAuth('JWT')
@Controller({
  path: 'investments/data-sources',
  version: '1',
})
export class DataSourceController {
  constructor(private readonly dataSourceService: DataSourceService) {}

  @Get()
  @ZodResponse({ status: 200, type: DataSourcesOutput })
  async get(@Request() req: JwtPayload & Request) {
    return this.dataSourceService.get(req.user.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':provider/test')
  @ZodResponse({ status: 200, type: DataSourceTestOutput })
  async test(@Request() req: JwtPayload & Request, @Param() params: Record<string, unknown>) {
    const { provider } = validate(DataSourceParamSchema, params);

    return this.dataSourceService.test(req.user.id, provider);
  }
}
