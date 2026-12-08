import { PayloadTooLargeException } from '@nestjs/common';

import { AttachmentTooLargeFilter } from './attachment-too-large.filter';

describe('AttachmentTooLargeFilter', () => {
  it('SHOULD reply 413 with the code and the limit', () => {
    const reply = jest.fn();
    const response = {};
    const filter = new AttachmentTooLargeFilter(
      { httpAdapter: { reply } } as never,
      { fileMaxBytes: 15728640 } as never,
    );

    filter.catch(new PayloadTooLargeException(), {
      switchToHttp: () => ({ getResponse: () => response }),
    } as never);

    expect(reply).toHaveBeenCalledWith(
      response,
      expect.objectContaining({ code: 'ATTACHMENT_TOO_LARGE', maxBytes: 15728640 }),
      413,
    );
  });
});
