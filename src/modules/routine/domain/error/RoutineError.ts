import { RoutineErrorCode } from '@routine/domain/enum';

// A rule of the routines domain that the request breaks; the application layer answers it as a 422 with the code
// (or a 409 for a stale write) and the optional `details`.
export class RoutineError extends Error {
  constructor(
    readonly code: RoutineErrorCode,
    message: string = code,
    readonly details?: Record<string, number | string>,
  ) {
    super(message);
    this.name = 'RoutineError';
  }
}
