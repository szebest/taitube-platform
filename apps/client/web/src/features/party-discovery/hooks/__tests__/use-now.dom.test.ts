import { act, renderHook } from '@testing-library/react';
import { useNow } from '../use-now';

describe('apps/client/web: useNow', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads the browser clock again every interval, and stops when it unmounts', () => {
    vi.setSystemTime(1_000);
    const { result, unmount } = renderHook(() => useNow(1000));
    expect(result.current).toBe(1_000);

    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    expect(result.current).toBe(4_000);

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
