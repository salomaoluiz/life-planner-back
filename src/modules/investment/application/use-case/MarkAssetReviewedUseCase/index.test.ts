import { allocationRow } from '@investment/domain/entity/mocks/allocation.fixture';
import { groupFixture } from '@investment/domain/entity/mocks/analysis.fixture';
import {
  agendaFixture,
  reviewFixture,
  reviewOwners,
} from '@investment/domain/entity/mocks/review.fixture';
import { InvestmentAssetClass, InvestmentAssetStatus } from '@investment/domain/enum';

import { analysisSpies, reviewSpies, setup, spies, unit } from './index.mocks';

const row = allocationRow('ITSA4', InvestmentAssetClass.BR_STOCK, {
  id: 'asset-1',
  ownerId: 'user-1',
});
const detail = { ...row, operations: [], valuations: [] };
const input = {
  accessibleOwners: reviewOwners,
  id: 'asset-1',
  reviewerId: 'user-1',
  reviewerName: 'Test User',
  today: '2026-12-03',
};

beforeEach(() => {
  spies.findAssetById.mockResolvedValue(detail);
  spies.findAssetsByOwners.mockResolvedValue([row]);
  reviewSpies.findSettings.mockResolvedValue({ enabled: true, windowMonths: 6 });
  unit.agenda.mockResolvedValue([
    agendaFixture({ assetId: 'asset-1', nextReviewOn: '2026-11-30' }),
    agendaFixture({ assetId: 'other', nextReviewOn: '2027-05-20' }),
  ]);
  unit.insertReview.mockImplementation(async (review) =>
    reviewFixture({ assetId: review.assetId, note: review.note, snapshot: review.snapshot }),
  );
});

describe('MarkAssetReviewedUseCase matrix (spec 142)', () => {
  const group = groupFixture({ id: 'group-1', position: 2, weight: 3 });

  it('SHOULD store one answer row per active question with its snapshot AND recompute the result', async () => {
    analysisSpies.findAssetGroups.mockResolvedValue([group]);

    const result = await setup.execute({
      ...input,
      answers: [
        { answer: 'YES' as never, questionId: 'q-1' },
        { answer: 'YES' as never, questionId: 'q-2' },
      ],
    });

    expect(unit.insertReview).toHaveBeenCalledWith(
      expect.objectContaining({
        answers: [
          expect.objectContaining({
            answer: 'YES',
            groupName: 'Fundamental',
            groupPosition: 2,
            groupWeight: 3,
            questionId: 'q-1',
            questionText: 'Question 1',
          }),
          expect.objectContaining({ answer: 'YES', questionHint: 'hint', questionId: 'q-2' }),
        ],
        matrix: { answered: 2, failed: false, score: 100, total: 2 },
      }),
    );
    expect(result.matrix).toMatchObject({ answered: 2, score: 100, total: 2 });
  });

  it('SHOULD answer 422 MATRIX_ANSWERS_INCOMPLETE with the missing ids in group then question order', async () => {
    const later = groupFixture({
      id: 'group-2',
      position: 5,
      questions: [{ hint: null, id: 'q-9', position: 0, text: 'Question 9' }],
    });

    analysisSpies.findAssetGroups.mockResolvedValue([later, group]);

    await expect(setup.execute(input)).rejects.toMatchObject({
      response: { code: 'MATRIX_ANSWERS_INCOMPLETE', details: { missing: ['q-1', 'q-2', 'q-9'] } },
      status: 422,
    });
    await expect(
      setup.execute({
        ...input,
        answers: [
          { answer: null, questionId: 'q-1' },
          { answer: 'YES' as never, questionId: 'q-2' },
          { answer: 'UNKNOWN' as never, questionId: 'q-9' },
        ],
      }),
    ).rejects.toMatchObject({
      response: { code: 'MATRIX_ANSWERS_INCOMPLETE', details: { missing: ['q-1'] } },
    });
    expect(unit.insertReview).not.toHaveBeenCalled();
  });

  it('SHOULD accept UNKNOWN as an answer AND score it neutral', async () => {
    analysisSpies.findAssetGroups.mockResolvedValue([group]);

    const result = await setup.execute({
      ...input,
      answers: [
        { answer: 'UNKNOWN' as never, questionId: 'q-1' },
        { answer: 'YES' as never, questionId: 'q-2' },
      ],
    });

    expect(result.matrix).toMatchObject({ answered: 1, score: 75, total: 2 });
  });

  it('SHOULD refuse a blank even when an eliminatory No is answered elsewhere', async () => {
    const gate = groupFixture({
      id: 'gate',
      kind: 'ELIMINATORY' as never,
      position: 0,
      questions: [{ hint: null, id: 'g-1', position: 0, text: 'Gate' }],
      weight: null,
    });

    analysisSpies.findAssetGroups.mockResolvedValue([gate, group]);

    await expect(
      setup.execute({ ...input, answers: [{ answer: 'NO' as never, questionId: 'g-1' }] }),
    ).rejects.toMatchObject({
      response: { code: 'MATRIX_ANSWERS_INCOMPLETE', details: { missing: ['q-1', 'q-2'] } },
    });
  });

  it('SHOULD have no matrix AND no requirement for an asset without linked group', async () => {
    analysisSpies.findAssetGroups.mockResolvedValue([]);

    const none = await setup.execute(input);

    expect(none.matrix).toBeNull();
    expect(unit.insertReview).toHaveBeenLastCalledWith(
      expect.objectContaining({ answers: [], matrix: null }),
    );
  });

  it('SHOULD answer 422 MATRIX_QUESTION_NOT_LINKED AND write nothing', async () => {
    analysisSpies.findAssetGroups.mockResolvedValue([group]);

    await expect(
      setup.execute({ ...input, answers: [{ answer: 'NO' as never, questionId: 'other' }] }),
    ).rejects.toMatchObject({ response: { code: 'MATRIX_QUESTION_NOT_LINKED' }, status: 422 });
    expect(unit.insertReview).not.toHaveBeenCalled();
  });
});

describe('MarkAssetReviewedUseCase', () => {
  it('SHOULD store the snapshot and draw the next date near the end of the window, never after it', async () => {
    const result = await setup.execute({ ...input, note: '  Still fine.  ' });

    expect(unit.insertReview).toHaveBeenCalledWith(
      expect.objectContaining({
        byName: 'Test User',
        note: 'Still fine.',
        reviewedOn: '2026-12-03',
        snapshot: expect.objectContaining({ currentValueCents: 105_300, portfolioBp: 10_000 }),
      }),
    );
    expect(result.nextReviewOn > '2027-05-01').toBe(true);
    expect(result.nextReviewOn <= '2027-06-03').toBe(true);
    expect(result.nextReviewOn).not.toBe('2027-05-20');
    expect(unit.setDates).toHaveBeenCalledWith([
      expect.objectContaining({ assetId: 'asset-1', postponedFromOn: null }),
    ]);
    expect(unit.setScore).not.toHaveBeenCalled();
  });

  it('SHOULD change the asset score in the same transaction AND keep it in the snapshot', async () => {
    await setup.execute({ ...input, score: 80 });

    expect(unit.setScore).toHaveBeenCalledWith('asset-1', 80);
    expect(unit.insertReview).toHaveBeenCalledWith(
      expect.objectContaining({ snapshot: expect.objectContaining({ score: 80 }) }),
    );
  });

  it('SHOULD save an empty note as null', async () => {
    await setup.execute({ ...input, note: '   ' });

    expect(unit.insertReview).toHaveBeenCalledWith(expect.objectContaining({ note: null }));
  });

  it('SHOULD refuse a missing asset, a note over 1000 characters AND a score out of range', async () => {
    spies.findAssetById.mockResolvedValueOnce(undefined);
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 404 });
    await expect(setup.execute({ ...input, note: 'x'.repeat(1001) })).rejects.toMatchObject({
      response: { code: 'NOTES_TOO_LONG' },
      status: 422,
    });
    await expect(setup.execute({ ...input, score: 101 })).rejects.toThrow();
  });

  it('SHOULD answer 422 when reviews are off, the asset is archived or is not in the agenda', async () => {
    reviewSpies.findSettings.mockResolvedValueOnce({ enabled: false, windowMonths: 6 });
    await expect(setup.execute(input)).rejects.toMatchObject({
      response: { code: 'REVIEW_NOT_ENABLED' },
    });

    spies.findAssetById.mockResolvedValueOnce({
      ...detail,
      status: InvestmentAssetStatus.ARCHIVED,
    });
    await expect(setup.execute(input)).rejects.toMatchObject({
      response: { code: 'ASSET_NOT_ACTIVE' },
    });

    unit.agenda.mockResolvedValueOnce([agendaFixture({ assetId: 'asset-1', nextReviewOn: null })]);
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 422 });
  });

  it('SHOULD refuse an archived family AND an asset the caller cannot reach', async () => {
    spies.findAssetById.mockResolvedValueOnce({
      ...detail,
      owner: 'FAMILY',
      ownerId: 'fam-archived',
    });
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 422 });

    spies.findAssetById.mockResolvedValueOnce({ ...detail, ownerId: 'someone-else' });
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 404 });
  });
});
