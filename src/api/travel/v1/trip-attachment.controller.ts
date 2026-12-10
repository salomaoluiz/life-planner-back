import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Request,
  Res,
  StreamableFile,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { ActivityAction, ActivityEntityType } from '@activity/domain/enum';
import { RecordsActivity } from '@api/activity/ActivityRecorder';
import { fromParam, fromResponse } from '@api/activity/descriptors';
import { AttachmentTooLargeFilter } from '@api/travel/v1/attachment-too-large.filter';
import {
  AttachmentFileQuerySchema,
  AttachmentItemOutput,
  AttachmentLinkBodySchema,
  AttachmentLinkOutput,
  AttachmentsOutput,
  AttachmentWriteOutput,
  RenameAttachmentBodySchema,
  ReorderAttachmentsBodySchema,
} from '@api/travel/v1/dto/attachment.dto';
import { TripAttachmentService } from '@api/travel/v1/trip-attachment.service';
import { PublicWhenSigned } from '@shared/infra/http/decorators/Public';
import { HttpResponse } from '@shared/infra/http/request-context';
import { JwtPayload } from '@shared/infra/jwt/types';
import { validate } from '@shared/infra/validation';

type Body = Record<string, unknown>;
type Req = JwtPayload & Request;

// RFC 5987: the display name plus the extension, safe for a header.
export function contentDisposition(disposition: string, name: string, extension: string): string {
  const full = `${name}.${extension}`;
  const ascii = full.replace(/[^\x20-\x7e]|["\\;]/g, '_');

  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(full)}`;
}

// Spec 152: files of a booking. `attachments/:id` and `bookings/:bookingId/attachments` are static prefixes.
@ApiBearerAuth('JWT')
@Controller({
  path: 'travel',
  version: '1',
})
export class TripAttachmentController {
  constructor(private readonly tripAttachmentService: TripAttachmentService) {}

  @Delete('attachments/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RecordsActivity({
    action: ActivityAction.DELETE,
    entityType: ActivityEntityType.TRIP_BOOKING_ATTACHMENT,
    idFrom: fromParam('id'),
  })
  async delete(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string) {
    await this.tripAttachmentService.delete(req.user.id, id);
  }

  // JWT, or a signed link (`sig`, `exp`, `uid`) for the places that cannot send the header.
  @Get('attachments/:id/file')
  @PublicWhenSigned()
  async file(
    @Request() req: Req,
    @Res({ passthrough: true }) response: HttpResponse,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Body,
    @Headers('if-none-match') ifNoneMatch?: string,
  ) {
    const parsed = validate(AttachmentFileQuerySchema, query);
    const file = await this.tripAttachmentService.file(req.user?.id, id, parsed);
    const etag = `"${file.attachment.sha256}${parsed.variant === 'thumb' ? '-thumb' : ''}"`;
    const remaining = file.exp ? Math.max(0, file.exp - Math.floor(Date.now() / 1000)) : undefined;

    response.set({
      'Cache-Control':
        remaining === undefined ? 'private, no-cache' : `private, max-age=${remaining}`,
      ETag: etag,
      'X-Content-Type-Options': 'nosniff',
    });

    if (ifNoneMatch === etag) {
      file.stream.destroy();
      response.status(HttpStatus.NOT_MODIFIED);

      return undefined;
    }

    if (file.contentType.startsWith('image/')) {
      response.set('Content-Security-Policy', "default-src 'none'; img-src 'self'");
    }

    response.set(
      'Content-Disposition',
      contentDisposition(parsed.disposition, file.attachment.name, file.attachment.extension),
    );

    return new StreamableFile(file.stream, { length: file.size, type: file.contentType });
  }

  @HttpCode(HttpStatus.OK)
  @Post('attachments/:id/link')
  @ZodResponse({ status: 200, type: AttachmentLinkOutput })
  async link(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Body) {
    return this.tripAttachmentService.link(
      req.user.id,
      id,
      validate(AttachmentLinkBodySchema, body ?? {}),
    );
  }

  @Get('bookings/:bookingId/attachments')
  @ZodResponse({ status: 200, type: AttachmentsOutput })
  async list(@Request() req: Req, @Param('bookingId', ParseUUIDPipe) bookingId: string) {
    return this.tripAttachmentService.list(req.user.id, bookingId);
  }

  @Patch('attachments/:id')
  @RecordsActivity({
    action: ActivityAction.UPDATE,
    entityType: ActivityEntityType.TRIP_BOOKING_ATTACHMENT,
    idFrom: fromParam('id'),
  })
  @ZodResponse({ status: 200, type: AttachmentItemOutput })
  async rename(@Request() req: Req, @Param('id', ParseUUIDPipe) id: string, @Body() body: Body) {
    return this.tripAttachmentService.rename(
      req.user.id,
      id,
      validate(RenameAttachmentBodySchema, body).name,
    );
  }

  // Reordering records nothing (spec 150).
  @HttpCode(HttpStatus.NO_CONTENT)
  @Put('bookings/:bookingId/attachments/order')
  async reorder(
    @Request() req: Req,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Body() body: Body,
  ) {
    await this.tripAttachmentService.reorder(
      req.user.id,
      bookingId,
      validate(ReorderAttachmentsBodySchema, body).ids,
    );
  }

  @Post('bookings/:bookingId/attachments')
  @RecordsActivity({
    action: ActivityAction.CREATE,
    entityType: ActivityEntityType.TRIP_BOOKING_ATTACHMENT,
    idFrom: fromResponse('item.id'),
  })
  @UseFilters(AttachmentTooLargeFilter)
  @UseInterceptors(FileInterceptor('file'))
  @ZodResponse({ status: 201, type: AttachmentWriteOutput })
  async upload(
    @Request() req: Req,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @UploadedFile() file: { buffer: Buffer; originalname?: string } | undefined,
    @Body() body: Body,
  ) {
    if (!file) {
      throw new BadRequestException('The file is required');
    }

    const name = typeof body?.name === 'string' ? body.name : undefined;

    return this.tripAttachmentService.upload(req.user.id, bookingId, file, name);
  }
}
