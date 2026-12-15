/**
 * Stands in for socket.io-client in tests: no network, and tests can play the
 * server's part with `serverEmit`.
 */
type Listener = (...args: unknown[]) => void;

export class FakeSocket {
  connected = false;
  private listeners = new Map<string, Listener[]>();
  private anyListeners: Listener[] = [];

  on(event: string, fn: Listener) {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), fn]);
    return this;
  }
  onAny(fn: Listener) {
    this.anyListeners.push(fn);
    return this;
  }
  removeAllListeners() {
    this.listeners.clear();
    this.anyListeners = [];
    return this;
  }
  connect() {
    this.connected = true;
    this.fire('connect');
    return this;
  }
  disconnect() {
    this.connected = false;
    return this;
  }
  private fire(event: string, ...args: unknown[]) {
    for (const fn of this.listeners.get(event) ?? []) fn(...args);
  }
  /** Delivers an event as if the server sent it. */
  serverEmit(event: string, payload: unknown = {}) {
    for (const fn of this.anyListeners) fn(event, payload);
    this.fire(event, payload);
  }
}

export const sockets: FakeSocket[] = [];

export function latestSocket(): FakeSocket {
  const s = sockets.at(-1);
  if (!s) throw new Error('No socket was opened');
  return s;
}

export function fakeIo() {
  const socket = new FakeSocket();
  sockets.push(socket);
  queueMicrotask(() => socket.connect());
  return socket;
}
