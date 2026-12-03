import { normalizeReviewNote, REVIEW_NOTE_MAX } from './index';

describe('normalizeReviewNote', () => {
  it('SHOULD trim the note AND turn empty text into null', () => {
    expect(normalizeReviewNote('  Vacancy went up.  ')).toBe('Vacancy went up.');
    expect(normalizeReviewNote('   ')).toBeNull();
    expect(normalizeReviewNote(null)).toBeNull();
    expect(normalizeReviewNote(undefined)).toBeNull();
    expect(REVIEW_NOTE_MAX).toBe(1000);
  });
});
