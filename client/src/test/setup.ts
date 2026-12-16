import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import i18n, { i18nReady } from '../i18n';
import { fakeIo, sockets } from './fakeSocket';

// No real socket in tests; see fakeSocket.ts.
vi.mock('socket.io-client', () => ({ io: fakeIo }));


// jsdom has no <dialog> support.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute('open', '');
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute('open');
};

beforeEach(async () => {
  await i18nReady;
  sockets.length = 0;
  localStorage.clear();
  await i18n.changeLanguage('fr');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
