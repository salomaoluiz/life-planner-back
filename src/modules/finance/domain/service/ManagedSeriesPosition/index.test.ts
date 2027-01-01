import { RecurrenceUnit } from '@finance/domain/enum';

import { ManagedPositionInput, openOccurrenceNumber, positionFor } from './index';

function input(fields: Partial<ManagedPositionInput> = {}): ManagedPositionInput {
  return {
    highestRealNumber: 0,
    mode: 'CALENDAR',
    openDate: '2027-01-15',
    rule: { interval: 1, unit: RecurrenceUnit.MONTH },
    skippedNumbers: [],
    taskEndDate: null,
    taskStartDate: '2027-01-15',
    ...fields,
  };
}

describe('positionFor', () => {
  it('SHOULD keep the task start date as the anchor of a calendar task AND open the occurrence of the open date', () => {
    expect(positionFor(input({ openDate: '2027-03-15' }))).toEqual({
      firstNumber: 1,
      lastGeneratedNumber: 2,
      nextOccurrenceDate: '2027-03-15',
      skippedNumbers: [],
      startDate: '2027-01-15',
    });
  });

  it('SHOULD advance firstNumber only when the open number would collide with a real row', () => {
    const position = positionFor(input({ highestRealNumber: 5, openDate: '2027-03-15' }));

    expect(position.firstNumber).toBe(4);
    expect(openOccurrenceNumber(position)).toBe(6);
  });

  it('SHOULD set the start date to the open date AND firstNumber to the highest real number + 1 from last done', () => {
    expect(
      positionFor(
        input({
          highestRealNumber: 3,
          mode: 'FROM_LAST_DONE',
          openDate: '2027-09-12',
          rule: { interval: 6, unit: RecurrenceUnit.MONTH },
          taskStartDate: '2027-01-01',
        }),
      ),
    ).toEqual({
      firstNumber: 4,
      lastGeneratedNumber: 0,
      nextOccurrenceDate: '2027-09-12',
      skippedNumbers: [],
      startDate: '2027-09-12',
    });
  });

  it('SHOULD keep the 034 day clamp of a monthly series anchored on the 31st (open 2027-04-30)', () => {
    const position = positionFor(input({ openDate: '2027-04-30', taskStartDate: '2027-01-31' }));

    expect(position).toMatchObject({ lastGeneratedNumber: 3, nextOccurrenceDate: '2027-04-30' });
    expect(openOccurrenceNumber(position)).toBe(4);
  });

  it('SHOULD give a null next date WHEN the task has no open date (ended)', () => {
    expect(positionFor(input({ openDate: null, taskEndDate: '2027-03-20' }))).toMatchObject({
      lastGeneratedNumber: 3,
      nextOccurrenceDate: null,
    });
    expect(
      positionFor(input({ mode: 'FROM_LAST_DONE', openDate: null })).nextOccurrenceDate,
    ).toBeNull();
  });

  it('SHOULD give a null next date WHEN the open date is after the task end date', () => {
    expect(
      positionFor(input({ openDate: '2027-05-15', taskEndDate: '2027-04-01' })).nextOccurrenceDate,
    ).toBeNull();
    expect(
      positionFor(
        input({ mode: 'FROM_LAST_DONE', openDate: '2027-05-15', taskEndDate: '2027-04-01' }),
      ).nextOccurrenceDate,
    ).toBeNull();
  });

  it('SHOULD be pure: the same input twice gives equal output AND the input is not changed', () => {
    const value = input({ openDate: '2027-06-15', skippedNumbers: [4] });
    const copy = JSON.parse(JSON.stringify(value)) as ManagedPositionInput;

    expect(positionFor(value)).toEqual(positionFor(value));
    expect(value).toEqual(copy);
  });

  it('SHOULD keep the skipped numbers (never reused)', () => {
    expect(positionFor(input({ skippedNumbers: [2, 3] })).skippedNumbers).toEqual([2, 3]);
    expect(
      positionFor(input({ mode: 'FROM_LAST_DONE', skippedNumbers: [7] })).skippedNumbers,
    ).toEqual([7]);
  });
});
