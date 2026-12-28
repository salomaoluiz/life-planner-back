import { RoutineErrorCode } from '@routine/domain/enum';

// A rule of the routines domain that the request breaks; the application layer answers it as a 422 with the code.
export class RoutineError extends Error {
  constructor(
    readonly code: RoutineErrorCode,
    message: string = code,
  ) {
    super(message);
    this.name = 'RoutineError';
  }
}
