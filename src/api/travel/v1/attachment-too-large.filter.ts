import { ArgumentsHost, Catch, ExceptionFilter, PayloadTooLargeException } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';

import { EnvService } from '@shared/infra/env/env.service';

// Spec 152 FR 7: multer refuses a file over `FILE_MAX_BYTES` while streaming; the answer carries the code and the limit.
@Catch(PayloadTooLargeException)
export class AttachmentTooLargeFilter implements ExceptionFilter {
  constructor(
    private readonly httpAdapterHost: HttpAdapterHost,
    private readonly env: EnvService,
  ) {}

  catch(_exception: PayloadTooLargeException, host: ArgumentsHost): void {
    const { httpAdapter } = this.httpAdapterHost;
    const context = host.switchToHttp();

    httpAdapter.reply(
      context.getResponse(),
      {
        code: 'ATTACHMENT_TOO_LARGE',
        maxBytes: this.env.fileMaxBytes,
        message: 'The file is too large',
        statusCode: 413,
      },
      413,
    );
  }
}
