import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { CommentRecipients } from './index';

const base = {
  acceptedMemberIds: new Set(['ana', 'bruno', 'carla']),
  authorId: 'ana',
  mentions: [] as string[],
  occurrenceOwnerId: null as null | string,
  ownerType: OwnerType.FAMILY,
};

describe('CommentRecipients', () => {
  it('SHOULD notify only the turn owner when nobody is mentioned', () => {
    expect(CommentRecipients.recipients({ ...base, occurrenceOwnerId: 'bruno' })).toEqual([
      { mentioned: false, userId: 'bruno' },
    ]);
  });

  it('SHOULD notify nobody for an any-member task without mentions', () => {
    expect(CommentRecipients.recipients(base)).toEqual([]);
  });

  it('SHOULD merge a mentioned owner into one entry marked mentioned', () => {
    expect(
      CommentRecipients.recipients({ ...base, mentions: ['bruno'], occurrenceOwnerId: 'bruno' }),
    ).toEqual([{ mentioned: true, userId: 'bruno' }]);
  });

  it('SHOULD leave the author out, drop non members AND keep both the mentioned and the owner', () => {
    expect(
      CommentRecipients.recipients({
        ...base,
        mentions: ['carla', 'ghost'],
        occurrenceOwnerId: 'ana',
      }),
    ).toEqual([{ mentioned: true, userId: 'carla' }]);
    expect(
      CommentRecipients.recipients({ ...base, mentions: ['carla'], occurrenceOwnerId: 'bruno' }),
    ).toEqual([
      { mentioned: true, userId: 'carla' },
      { mentioned: false, userId: 'bruno' },
    ]);
  });

  it('SHOULD notify nobody in a personal routine', () => {
    expect(
      CommentRecipients.recipients({
        ...base,
        mentions: ['bruno'],
        occurrenceOwnerId: 'bruno',
        ownerType: OwnerType.USER,
      }),
    ).toEqual([]);
  });
});
