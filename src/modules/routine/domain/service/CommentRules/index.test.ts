import { RoutineErrorCode } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { CommentRules } from './index';

const members = new Set(['u1', 'u2']);

describe('CommentRules', () => {
  it('SHOULD let only the author of a writable occurrence edit', () => {
    expect(CommentRules.canEdit({ authorId: 'u1', readOnly: false, viewerId: 'u1' })).toBe(true);
    expect(CommentRules.canEdit({ authorId: 'u1', readOnly: true, viewerId: 'u1' })).toBe(false);
    expect(CommentRules.canEdit({ authorId: 'u2', readOnly: false, viewerId: 'u1' })).toBe(false);
    expect(CommentRules.canEdit({ authorId: null, readOnly: false, viewerId: 'u1' })).toBe(false);
  });

  it('SHOULD drop the author from the mentions', () => {
    expect(
      CommentRules.assertMentions({
        acceptedMemberIds: members,
        authorId: 'u1',
        mentions: ['u1', 'u2'],
        ownerType: OwnerType.FAMILY,
      }),
    ).toEqual(['u2']);
  });

  it('SHOULD refuse a mention in a personal routine AND a token that is not a member', () => {
    expect(() =>
      CommentRules.assertMentions({
        acceptedMemberIds: members,
        authorId: 'u1',
        mentions: ['u2'],
        ownerType: OwnerType.USER,
      }),
    ).toThrow(expect.objectContaining({ code: RoutineErrorCode.MENTION_NOT_ALLOWED }));
    expect(() =>
      CommentRules.assertMentions({
        acceptedMemberIds: members,
        authorId: 'u1',
        mentions: ['u9'],
        ownerType: OwnerType.FAMILY,
      }),
    ).toThrow(expect.objectContaining({ code: RoutineErrorCode.MENTION_NOT_ALLOWED }));
  });

  it('SHOULD refuse the 201st comment', () => {
    expect(() => CommentRules.assertLimit(199)).not.toThrow();
    expect(() => CommentRules.assertLimit(200)).toThrow(
      expect.objectContaining({ code: RoutineErrorCode.COMMENT_LIMIT }),
    );
  });
});
