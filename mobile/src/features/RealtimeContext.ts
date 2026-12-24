import { createContext, useContext } from 'react';

export const RealtimeContext = createContext({ connected: false });

/** Polling interval for a query: none while live updates arrive, a fallback otherwise. */
export function useFallbackPolling(ms = 60_000): number | false {
  return useContext(RealtimeContext).connected ? false : ms;
}
