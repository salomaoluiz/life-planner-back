import { BadRequestException, Inject } from '@nestjs/common';

import { GetPointsLedgerInput, GetPointsLedgerSchema } from '@routine/application/dto/Points';
import { assertFamilyReadable } from '@routine/application/service/PointsAccess';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { ROUTINE_POINTS_LEDGER, RoutineErrorCode } from '@routine/domain/enum';
import { IRoutinePointsRepository, LedgerPage } from '@routine/domain/repository';
import { monthOf } from '@routine/domain/service/RoutinePointsGoal';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

function monthIndex(month: string): number {
  const [year, value] = month.split('-').map(Number);

  return year * 12 + value - 1;
}

// Spec 189 FR 21: the viewer's own lines of one month, newest first, keyset pages of 50, up to 24 months back (the current one
// is the default). A month in the future or older than that is a 400.
export class GetRoutinePointsLedgerUseCase implements UseCaseWithParams<
  GetPointsLedgerInput,
  LedgerPage
> {
  constructor(
    @Inject('IRoutinePointsRepository') private readonly points: IRoutinePointsRepository,
  ) {}

  async execute(params: GetPointsLedgerInput): Promise<LedgerPage> {
    const input = validate(GetPointsLedgerSchema, params);

    return withRoutineErrors(async () => {
      assertFamilyReadable(input.accessibleOwners, input.familyId);

      const current = monthOf(input.today);
      const month = input.month ?? current;
      const back = monthIndex(current) - monthIndex(month);

      if (back < 0 || back > ROUTINE_POINTS_LEDGER.monthsBack) {
        throw new BadRequestException({
          code: RoutineErrorCode.MONTH_OUT_OF_RANGE,
          message: 'The month is out of range',
          statusCode: 400,
        });
      }

      return this.points.readLedger({
        cursor: input.cursor,
        familyId: input.familyId,
        limit: ROUTINE_POINTS_LEDGER.pageSize,
        month,
        userId: input.userId,
      });
    });
  }
}
