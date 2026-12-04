import { AnalysisGroupSync } from '@investment/application/service/AnalysisGroupSync';

export const analysisGroupSpies = { onChanged: jest.fn(), onCreated: jest.fn() };
export const analysisGroupProviders = [
  { provide: AnalysisGroupSync, useValue: analysisGroupSpies },
];
