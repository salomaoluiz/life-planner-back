import { mocks, setup } from './index.mocks';

const now = new Date('2026-12-23T12:00:00.000Z');

describe('DropStaleSwapDeliveriesUseCase', () => {
  it('SHOULD mark INVALID / REQUEST_CLOSED the pending request pushes whose request is not open any more AND leave the open ones', async () => {
    mocks.notificationRepository.findPendingSwapRequestDeliveries.mockResolvedValue([
      { deliveryId: 'd1', requestId: 'open' },
      { deliveryId: 'd2', requestId: 'closed' },
      { deliveryId: 'd3', requestId: 'closed' },
    ]);

    const openIds = jest.fn().mockResolvedValue(['open']);

    await expect(setup.execute({ now, openIds })).resolves.toBe(2);
    expect(openIds).toHaveBeenCalledWith(['open', 'closed']);
    expect(mocks.notificationRepository.updateDeliveries).toHaveBeenCalledWith([
      { error: 'REQUEST_CLOSED', id: 'd2', status: 'INVALID' },
      { error: 'REQUEST_CLOSED', id: 'd3', status: 'INVALID' },
    ]);
  });

  it('SHOULD ask the repository for the request pushes only (other events are never listed)', async () => {
    await setup.execute({ now, openIds: jest.fn() });

    expect(mocks.notificationRepository.findPendingSwapRequestDeliveries).toHaveBeenCalledWith(500);
  });

  it('SHOULD make no query for the open ids and write nothing when there is no pending request push', async () => {
    const openIds = jest.fn();

    await expect(setup.execute({ now, openIds })).resolves.toBe(0);
    expect(openIds).not.toHaveBeenCalled();
    expect(mocks.notificationRepository.updateDeliveries).not.toHaveBeenCalled();
  });
});
