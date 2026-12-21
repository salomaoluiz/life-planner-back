import {
  addMonths,
  computeSchedule,
  equivalentRate,
  installmentsFromAmortization,
  monthlyRate,
  monthsBetween,
  paymentDateOf,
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

// endregion Mocks

const mocks = { apartment: apartmentMock, car: carMock };
const spies = {};
const setup = {
  addMonths,
  computeSchedule,
  equivalentRate,
  installmentsFromAmortization,
  monthlyRate,
  monthsBetween,
  paymentDateOf,
};

export { mocks, setup, spies };
