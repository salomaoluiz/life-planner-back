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

import {
  BrandPricesOutput,
  CreateBrandApiSchema,
  CreateBrandBody,
  DayQueryApiSchema,
  GroupQuerySchema,
  GroupSuggestionsOutput,
  MergeItemsApiSchema,
  MergeItemsBody,
  SplitBrandApiSchema,
  SplitBrandBody,
  SplitResultOutput,
  UpdateBrandApiSchema,
  UpdateBrandBody,
} from '@api/stock/v1/dto/brand.dto';
import { StockItemOutput } from '@api/stock/v1/dto/stock.dto';
import { StockBrandService } from '@api/stock/v1/stockBrand.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

// Registered BEFORE `StockController`: `group-suggestions` must not be read as an item id.
@ApiBearerAuth('JWT')
@Controller({ path: 'stock/items/group-suggestions', version: '1' })
export class StockGroupController {
  constructor(private readonly brandService: StockBrandService) {}

  @ApiNoContentResponse()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post(':key/dismiss')
  async dismiss(
    @Request() req: JwtPayload & Request,
    @Param('key') key: string,
    @Query() query: Record<string, unknown>,
  ) {
    const { ownerId } = validate(GroupQuerySchema, query);

    await this.brandService.dismissGroup(req.user.id, ownerId, key);
  }

  @Get()
  @ZodResponse({ status: 200, type: GroupSuggestionsOutput })
  async list(@Request() req: JwtPayload & Request, @Query() query: Record<string, unknown>) {
    const { ownerId } = validate(GroupQuerySchema, query);

    return this.brandService.getGroupSuggestions(req.user.id, ownerId);
  }
}

@ApiBearerAuth('JWT')
@Controller({ path: 'stock/items/:id', version: '1' })
export class StockBrandController {
  constructor(private readonly brandService: StockBrandService) {}

  @Post('brands')
  @ZodResponse({ status: 201, type: StockItemOutput })
  async create(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateBrandBody,
    @Query() query: Record<string, unknown>,
  ) {
    const { today } = validate(DayQueryApiSchema, query);

    return this.brandService.createBrand(
      req.user.id,
      id,
      validate(CreateBrandApiSchema, body),
      today,
    );
  }

  @Delete('brands/:brandId')
  @ZodResponse({ status: 200, type: StockItemOutput })
  async delete(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('brandId', ParseUUIDPipe) brandId: string,
    @Query() query: Record<string, unknown>,
  ) {
    const { today } = validate(DayQueryApiSchema, query);

    return this.brandService.deleteBrand(req.user.id, id, brandId, today);
  }

  @HttpCode(HttpStatus.OK)
  @Post('merge')
  @ZodResponse({ status: 200, type: StockItemOutput })
  async merge(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: MergeItemsBody,
    @Query() query: Record<string, unknown>,
  ) {
    const { today } = validate(DayQueryApiSchema, query);

    return this.brandService.merge(req.user.id, id, validate(MergeItemsApiSchema, body), today);
  }

  @Get('brand-prices')
  @ZodResponse({ status: 200, type: BrandPricesOutput })
  async prices(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Record<string, unknown>,
  ) {
    const { today } = validate(DayQueryApiSchema, query);

    return this.brandService.getBrandPrices(req.user.id, id, today);
  }

  @HttpCode(HttpStatus.OK)
  @Post('brands/:brandId/split')
  @ZodResponse({ status: 200, type: SplitResultOutput })
  async split(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('brandId', ParseUUIDPipe) brandId: string,
    @Body() body: SplitBrandBody,
    @Query() query: Record<string, unknown>,
  ) {
    const { today } = validate(DayQueryApiSchema, query);

    return this.brandService.split(
      req.user.id,
      id,
      brandId,
      validate(SplitBrandApiSchema, body),
      today,
    );
  }

  @Patch('brands/:brandId')
  @ZodResponse({ status: 200, type: StockItemOutput })
  async update(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('brandId', ParseUUIDPipe) brandId: string,
    @Body() body: UpdateBrandBody,
    @Query() query: Record<string, unknown>,
  ) {
    const { today } = validate(DayQueryApiSchema, query);

    return this.brandService.updateBrand(
      req.user.id,
      id,
      brandId,
      validate(UpdateBrandApiSchema, body),
      today,
    );
  }
}
