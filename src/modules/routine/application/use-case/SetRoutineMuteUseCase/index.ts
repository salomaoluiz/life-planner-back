import { Inject } from '@nestjs/common';

import { SetMuteInput, SetMuteSchema } from '@routine/application/dto/Notice';
import { loadReadableRoutine } from '@routine/application/service/RoutineAccess';
import { IRoutineNoticeRepository, IRoutineRepository } from '@routine/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 180 FR 17: a reader of the routine mutes or unmutes its reminder, summary and alert notices for themselves. Idempotent;
// an archived routine or family is still readable, so the mute can still be changed; 404 for a routine the caller cannot read.
export class SetRoutineMuteUseCase implements UseCaseWithParams<SetMuteInput, { muted: boolean }> {
  constructor(
    @Inject('IRoutineNoticeRepository') private readonly notices: IRoutineNoticeRepository,
    @Inject('IRoutineRepository') private readonly routines: IRoutineRepository,
  ) {}

  async execute(params: SetMuteInput): Promise<{ muted: boolean }> {
    const input = validate(SetMuteSchema, params);
    const routine = await loadReadableRoutine(
      this.routines,
      input.accessibleOwners,
      input.routineId,
    );

    await this.notices.setMuted(routine.id, input.userId, input.muted);

    return { muted: input.muted };
  }
}
