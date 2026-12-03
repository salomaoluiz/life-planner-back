import { ReviewAgendaSync } from '@investment/application/service/ReviewAgendaSync';

export const reviewAgendaSpies = { reconcile: jest.fn() };
export const reviewAgendaProviders = [{ provide: ReviewAgendaSync, useValue: reviewAgendaSpies }];
