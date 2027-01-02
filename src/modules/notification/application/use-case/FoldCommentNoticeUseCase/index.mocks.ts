import { Test } from '@nestjs/testing';

import { defaultPreferences } from '@notification/domain/entity/NotificationPreferences';

import { FoldCommentNoticeUseCase } from './index';

export const notices = {
  create: jest.fn(),
  findLatestCommentNotice: jest.fn(),
  updateCommentNotice: jest.fn(),
};

export let setup: FoldCommentNoticeUseCase;

beforeEach(async () => {
  jest.resetAllMocks();
  notices.findLatestCommentNotice.mockResolvedValue(null);

  const module = await Test.createTestingModule({
    providers: [
      FoldCommentNoticeUseCase,
      { provide: 'INotificationRepository', useValue: notices },
    ],
  }).compile();

  setup = module.get(FoldCommentNoticeUseCase);
});

export const comment = { dueDate: '2026-12-23', id: 'c1', taskId: 't1' };
export const preferences = defaultPreferences('user-2');
// 14:00 in Sao Paulo, outside the quiet hours (22:00-07:00).
export const now = new Date('2026-12-23T17:00:00.000Z');
export const base = {
  actorName: 'Ana Souza',
  comment,
  excerpt: 'acabou',
  familyId: 'fam-1',
  now,
  taskName: 'Lixo',
  whenLabel: () => 'hoje',
};
