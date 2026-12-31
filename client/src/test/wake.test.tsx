import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ServerWakeGate } from '../components/ServerWakeGate';
import '../i18n';

const up = () => Promise.resolve(new Response('{"status":"ok"}', { status: 200 }));
// What a sleeping host answers: its own HTML page, or the proxy's timeout.
const hostPage = () => Promise.resolve(new Response('<html>Starting…</html>', { status: 200 }));
const timeout = () => Promise.resolve(new Response('', { status: 504 }));
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const fetchMock = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

it('opens the app at once when the server is awake, and keeps it awake', async () => {
  fetchMock.mockImplementation(up);
  render(<ServerWakeGate>the app</ServerWakeGate>);
  await wait(0);
  expect(screen.getByText('the app')).toBeInTheDocument();
  expect(screen.queryByRole('status')).toBeNull();
  await wait(10 * 60 * 1000);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('shows a notice while the server starts, then opens the app', async () => {
  fetchMock.mockImplementationOnce(timeout).mockImplementationOnce(hostPage).mockImplementation(up);
  render(<ServerWakeGate>the app</ServerWakeGate>);
  await wait(2600);
  expect(screen.getByRole('status')).toBeInTheDocument();
  expect(screen.queryByText('the app')).toBeNull();
  await wait(6000);
  expect(screen.getByText('the app')).toBeInTheDocument();
  expect(screen.queryByRole('status')).toBeNull();
});
