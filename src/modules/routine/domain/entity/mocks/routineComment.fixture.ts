import { RoutineOccurrenceCommentEntity } from '@routine/domain/entity/RoutineOccurrenceCommentEntity';
import { IRoutineCommentRepository } from '@routine/domain/repository';

export function commentFixture(
  overrides: Partial<RoutineOccurrenceCommentEntity> = {},
): RoutineOccurrenceCommentEntity {
  return {
    authorId: 'user-1',
    body: 'Acabou o saco',
    createdAt: new Date('2026-12-23T12:00:00.000Z'),
    dueDate: '2026-12-23',
    editedAt: null,
    id: 'comment-1',
    mentions: [],
    taskId: 'task-1',
    ...overrides,
  };
}
export function commentRepositorySpies(): Record<keyof IRoutineCommentRepository, jest.Mock> {
  return {
    countByOccurrences: jest.fn(),
    countByRoutines: jest.fn(),
    countForOccurrence: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
    deleteReadsByMember: jest.fn(),
    findById: jest.fn(),
    findReadAt: jest.fn(),
    list: jest.fn(),
    markRead: jest.fn(),
    update: jest.fn(),
  };
}
