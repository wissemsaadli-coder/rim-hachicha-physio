import { createContext, useContext } from 'react';

/** Kept apart from the provider so screens can read it without loading the socket client. */
export const RealtimeContext = createContext({ connected: false });

/** True while live updates arrive, so screens can stop polling. */
export function useRealtime() {
  return useContext(RealtimeContext);
}

/** Polling interval for a query: none while live updates work, a fallback otherwise. */
export function useFallbackPolling(ms = 60_000): number | false {
  return useRealtime().connected ? false : ms;
}
