import { IRoutineNoticeRepository } from '@routine/domain/repository';

export function routineNoticeRepositorySpies(): Record<keyof IRoutineNoticeRepository, jest.Mock> {
  return {
    findMutes: jest.fn().mockResolvedValue(new Set<string>()),
    findMutesOfUser: jest.fn().mockResolvedValue(new Set<string>()),
    isMuted: jest.fn().mockResolvedValue(false),
    setMuted: jest.fn().mockResolvedValue(undefined),
  };
}
