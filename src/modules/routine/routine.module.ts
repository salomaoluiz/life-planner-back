import { Module } from '@nestjs/common';

import { CreateRoutineTaskUseCase } from '@routine/application/use-case/CreateRoutineTaskUseCase';
import { CreateRoutineUseCase } from '@routine/application/use-case/CreateRoutineUseCase';
import { DeleteRoutinesByOwnerUseCase } from '@routine/application/use-case/DeleteRoutinesByOwnerUseCase';
import { DeleteRoutineTaskUseCase } from '@routine/application/use-case/DeleteRoutineTaskUseCase';
import { DeleteRoutineUseCase } from '@routine/application/use-case/DeleteRoutineUseCase';
import { GetRoutineByIdUseCase } from '@routine/application/use-case/GetRoutineByIdUseCase';
import { ListRoutinesUseCase } from '@routine/application/use-case/ListRoutinesUseCase';
import { RemoveRoutineAssigneesByMemberUseCase } from '@routine/application/use-case/RemoveRoutineAssigneesByMemberUseCase';
import { UpdateRoutineTaskUseCase } from '@routine/application/use-case/UpdateRoutineTaskUseCase';
import { UpdateRoutineUseCase } from '@routine/application/use-case/UpdateRoutineUseCase';
import { RoutineDatasource } from '@routine/data/datasource/RoutineDatasource';
import { RoutineRepository } from '@routine/data/repository/RoutineRepository';

const USE_CASES = [
  CreateRoutineTaskUseCase,
  CreateRoutineUseCase,
  DeleteRoutinesByOwnerUseCase,
  DeleteRoutineTaskUseCase,
  DeleteRoutineUseCase,
  GetRoutineByIdUseCase,
  ListRoutinesUseCase,
  RemoveRoutineAssigneesByMemberUseCase,
  UpdateRoutineTaskUseCase,
  UpdateRoutineUseCase,
];

// Spec 173: routines and tasks. The module imports no other module: the API layer passes the readable owners, the
// family member ids and the icon catalog.
@Module({
  exports: USE_CASES,
  providers: [
    ...USE_CASES,
    { provide: 'IRoutineDatasource', useClass: RoutineDatasource },
    { provide: 'IRoutineRepository', useClass: RoutineRepository },
  ],
})
export class RoutineModule {}
