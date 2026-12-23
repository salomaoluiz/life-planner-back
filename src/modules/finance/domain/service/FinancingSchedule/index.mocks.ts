import {
  addMonths,
  computeSchedule,
  equivalentRate,
  installmentsFromAmortization,
  minimumInstallmentOf,
  monthlyRate,
  monthsBetween,
  monthsToPayOff,
  paymentDateOf,
  reducedInstallmentAmount,
  ScheduleFinancing,
} from './index';

// region Mocks

const apartmentMock: ScheduleFinancing = {
  feesTotal: 8730,
  installments: 119,
  mode: 'REDUCE_INSTALLMENT',
  principal: 17850000,
  rateUnit: 'YEAR',
  rateValue: 10.5,
  startMonth: '2027-01',
};
const carMock: ScheduleFinancing = {
  feesTotal: 0,
  installments: 25,
  mode: 'REDUCE_INSTALLMENT',
  principal: 4000000,
  rateUnit: 'MONTH',
  rateValue: 1.49,
  startMonth: '2027-01',
};
// Spec 171: the apartment paid with a fixed installment of R$ 3.000,00.
const fixedMock: ScheduleFinancing = {
  ...apartmentMock,
  installmentAmount: 300000,
  installments: 87,
  termKind: 'FIXED_INSTALLMENT',
};

// endregion Mocks

const mocks = { apartment: apartmentMock, car: carMock, fixed: fixedMock };
const spies = {};
const setup = {
  addMonths,
  computeSchedule,
  equivalentRate,
  installmentsFromAmortization,
  minimumInstallmentOf,
  monthlyRate,
  monthsBetween,
  monthsToPayOff,
  paymentDateOf,
  reducedInstallmentAmount,
};

export { mocks, setup, spies };
