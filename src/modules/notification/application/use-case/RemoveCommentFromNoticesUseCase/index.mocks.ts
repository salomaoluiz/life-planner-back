import { Test } from '@nestjs/testing';

import { RemoveCommentFromNoticesUseCase } from './index';

export const notices = {
  deleteNotice: jest.fn(),
  findPendingCommentNotices: jest.fn(),
  updateCommentNotice: jest.fn(),
};

export let setup: RemoveCommentFromNoticesUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      RemoveCommentFromNoticesUseCase,
      { provide: 'INotificationRepository', useValue: notices },
    ],
  }).compile();

  setup = module.get(RemoveCommentFromNoticesUseCase);
});
