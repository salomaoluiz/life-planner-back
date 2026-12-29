import { Module } from '@nestjs/common';

import { CountMarksUseCase } from '@routine/application/use-case/CountMarksUseCase';
import { CreateRoutineTaskUseCase } from '@routine/application/use-case/CreateRoutineTaskUseCase';
import { CreateRoutineUseCase } from '@routine/application/use-case/CreateRoutineUseCase';
import { DeleteRoutinesByOwnerUseCase } from '@routine/application/use-case/DeleteRoutinesByOwnerUseCase';
import { DeleteRoutineTaskUseCase } from '@routine/application/use-case/DeleteRoutineTaskUseCase';
import { DeleteRoutineUseCase } from '@routine/application/use-case/DeleteRoutineUseCase';
import { DeleteTaskMarkUseCase } from '@routine/application/use-case/DeleteTaskMarkUseCase';
import { GetRoutineBalanceUseCase } from '@routine/application/use-case/GetRoutineBalanceUseCase';
import { GetRoutineByIdUseCase } from '@routine/application/use-case/GetRoutineByIdUseCase';
import { GetRoutineDayUseCase } from '@routine/application/use-case/GetRoutineDayUseCase';
import { ListRoutinesUseCase } from '@routine/application/use-case/ListRoutinesUseCase';
import { RemoveRoutineAssigneesByMemberUseCase } from '@routine/application/use-case/RemoveRoutineAssigneesByMemberUseCase';
import { SetTaskMarkUseCase } from '@routine/application/use-case/SetTaskMarkUseCase';
import { UpdateRoutineTaskUseCase } from '@routine/application/use-case/UpdateRoutineTaskUseCase';
import { UpdateRoutineUseCase } from '@routine/application/use-case/UpdateRoutineUseCase';
import { RoutineDatasource } from '@routine/data/datasource/RoutineDatasource';
import { RoutineMarkDatasource } from '@routine/data/datasource/RoutineMarkDatasource';
import { RoutineMarkRepository } from '@routine/data/repository/RoutineMarkRepository';
import { RoutineRepository } from '@routine/data/repository/RoutineRepository';

const USE_CASES = [
  CountMarksUseCase,
  CreateRoutineTaskUseCase,
  CreateRoutineUseCase,
  DeleteRoutinesByOwnerUseCase,
  DeleteRoutineTaskUseCase,
  DeleteRoutineUseCase,
  DeleteTaskMarkUseCase,
  GetRoutineBalanceUseCase,
  GetRoutineByIdUseCase,
  GetRoutineDayUseCase,
  ListRoutinesUseCase,
  RemoveRoutineAssigneesByMemberUseCase,
  SetTaskMarkUseCase,
  UpdateRoutineTaskUseCase,
  UpdateRoutineUseCase,
];

// Spec 173: routines and tasks. Spec 174: the marks of their occurrences. The module imports no other module: the API layer passes the readable owners, the
// family member ids and the icon catalog.
@Module({
  exports: USE_CASES,
  providers: [
    ...USE_CASES,
    { provide: 'IRoutineDatasource', useClass: RoutineDatasource },
    { provide: 'IRoutineMarkDatasource', useClass: RoutineMarkDatasource },
    { provide: 'IRoutineMarkRepository', useClass: RoutineMarkRepository },
    { provide: 'IRoutineRepository', useClass: RoutineRepository },
  ],
})
export class RoutineModule {}
