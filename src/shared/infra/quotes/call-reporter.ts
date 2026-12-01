import { AsyncLocalStorage } from 'node:async_hooks';

import { errorCodeOf, toSourceError } from './types';

// Spec 132 FR 2: every wrapper reports each HTTP call through a callback it never persists itself. The callback
// travels with the async context of the run that owns it, so concurrent runs (job, user action) never mix.
export interface CallReport {
  // Short code of a failure (`LIMIT`, `TIMEOUT`, ...); absent on success.
  errorCode?: string;
  provider: string;
}
export type CallReporter = (report: CallReport) => void;

const storage = new AsyncLocalStorage<CallReporter>();

export async function withCallReporter<T>(
  reporter: CallReporter,
  fn: () => Promise<T>,
): Promise<T> {
  return storage.run(reporter, fn);
}

// Reports a call made outside `trackedCall` (tests and wrappers that count by hand).
export function reportCall(report: CallReport): void {
  storage.getStore()?.(report);
}

// Runs one HTTP call and reports it; the original error is rethrown untouched.
export async function trackedCall<T>(provider: string, call: () => Promise<T>): Promise<T> {
  try {
    const result = await call();

    storage.getStore()?.({ provider });

    return result;
  } catch (error) {
    storage.getStore()?.({ errorCode: errorCodeOf(toSourceError(error)), provider });

    throw error;
  }
}
