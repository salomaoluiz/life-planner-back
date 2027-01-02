import { compile, harness } from '../commentHarness.mocks';
import { DeleteMemberCommentReadsUseCase } from './index';

describe('DeleteMemberCommentReadsUseCase', () => {
  it('SHOULD delete the read rows of the member in the family', async () => {
    const useCase = await compile(DeleteMemberCommentReadsUseCase);

    await useCase.execute({ familyId: 'fam-1', userId: 'user-2' });

    expect(harness.comments.deleteReadsByMember).toHaveBeenCalledWith('fam-1', 'user-2');
  });
});
