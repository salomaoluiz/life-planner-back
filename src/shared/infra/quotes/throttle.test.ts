import { Throttle } from './throttle';

describe('Throttle', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('SHOULD not wait on the first call AND wait the interval on the next', async () => {
    jest.useFakeTimers();
    const throttle = new Throttle(1000);
    const order: string[] = [];

    await throttle.wait();
    order.push('first');
    const second = throttle.wait().then(() => order.push('second'));

    await jest.advanceTimersByTimeAsync(999);

    expect(order).toEqual(['first']);

    await jest.advanceTimersByTimeAsync(1);
    await second;

    expect(order).toEqual(['first', 'second']);
  });
});
