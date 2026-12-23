import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromResponse } from '@api/activity/descriptors';
import {
  AssetReviewsOutput,
  AssetReviewsQuerySchema,
  MarkReviewedBodySchema,
  MarkReviewedOutput,
  PostponeOutput,
  PostponeReviewBodySchema,
  ReviewContextOutput,
  ReviewContextQuerySchema,
  ReviewSettingsOutput,
  ReviewsOutput,
  ReviewsQuerySchema,
  ReviewsSummaryOutput,
  ReviewsSummaryQuerySchema,
  SetReviewSettingsBodySchema,
  UndoOutput,
} from '@api/investment/v1/dto/review.dto';
import { ReviewService } from '@api/investment/v1/review.service';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

// Spec 141: spaced reviews of the assets of one owner (section, settings, review, postpone and the asset history).
@ApiBearerAuth('JWT')
@Controller({
  path: 'investments',
  version: '1',
})
export class ReviewController {
  constructor(private readonly reviewService: ReviewService) {}

  @Get('reviews')
  @ZodResponse({ status: 200, type: ReviewsOutput })
  async get(@Request() req: JwtPayload & Request, @Query() query: Record<string, unknown>) {
    const { ownerId, today } = validate(ReviewsQuerySchema, query);

    return this.reviewService.get(req.user.id, ownerId, today);
  }

  @Get('assets/:id/reviews')
  @ZodResponse({ status: 200, type: AssetReviewsOutput })
  async getAssetReviews(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.reviewService.getAssetReviews(
      req.user.id,
      id,
      validate(AssetReviewsQuerySchema, query).cursor,
    );
  }

  // Spec 170: the numbers the review modal shows while answering (stored data only, 404 when not readable).
  @Get('assets/:id/review-context')
  @ZodResponse({ status: 200, type: ReviewContextOutput })
  async getContext(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.reviewService.getContext(
      req.user.id,
      id,
      validate(ReviewContextQuerySchema, query).today,
    );
  }

  @Get('reviews/summary')
  @ZodResponse({ status: 200, type: ReviewsSummaryOutput })
  async getSummary(@Request() req: JwtPayload & Request, @Query() query: Record<string, unknown>) {
    const { ownerId, today } = validate(ReviewsSummaryQuerySchema, query);

    return this.reviewService.getSummary(req.user.id, ownerId, today);
  }

  @Post('assets/:id/reviews')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.INVESTMENT_REVIEW,
    idFrom: fromResponse('review.id'),
  })
  @ZodResponse({ status: 201, type: MarkReviewedOutput })
  async markReviewed(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.reviewService.markReviewed(req.user.id, id, validate(MarkReviewedBodySchema, body));
  }

  @HttpCode(HttpStatus.OK)
  @Post('assets/:id/reviews/postpone')
  @ZodResponse({ status: 200, type: PostponeOutput })
  async postpone(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.reviewService.postpone(
      req.user.id,
      id,
      validate(PostponeReviewBodySchema, body ?? {}).today,
    );
  }

  @Put('reviews/settings')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.INVESTMENT_REVIEW_SETTINGS,
    idFrom: (context) => (context.body as { ownerId?: string }).ownerId,
  })
  @ZodResponse({ status: 200, type: ReviewSettingsOutput })
  async setSettings(@Request() req: JwtPayload & Request, @Body() body: Record<string, unknown>) {
    return this.reviewService.setSettings(req.user.id, validate(SetReviewSettingsBodySchema, body));
  }

  @Delete('assets/:id/reviews/postpone')
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ status: 200, type: UndoOutput })
  async undoPostpone(
    @Request() req: JwtPayload & Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.reviewService.undoPostpone(
      req.user.id,
      id,
      validate(ReviewsSummaryQuerySchema, query).today,
    );
  }
}
