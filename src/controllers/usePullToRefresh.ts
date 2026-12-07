import { useCallback, useRef, useState } from 'react';

/**
 * Pull-to-refresh state + in-flight guard so overlapping pulls are ignored
 * and the spinner always clears when `work` settles.
 */
export function usePullToRefresh(work: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  const inFlight = useRef(false);

  const onRefresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setRefreshing(true);
    try {
      await work();
    } finally {
      inFlight.current = false;
      setRefreshing(false);
    }
  }, [work]);

  return { refreshing, onRefresh };
}
