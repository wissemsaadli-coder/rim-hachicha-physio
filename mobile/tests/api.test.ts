import { beforeEach, describe, expect, it, vi } from 'vitest';

let saved: unknown = null;
vi.mock('@/lib/tokenStore', () => ({
  loadTokens: async () => saved,
  saveTokens: async (value: unknown) => void (saved = value),
  clearTokens: async () => void (saved = null),
}));

const CLINIC = 'https://one.tn';
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const denied = () => json(401, { error: { code: 'UNAUTHENTICATED' } });
const tokens = (n: number) => ({ accessToken: `access-${n}`, refreshToken: `refresh-${n}` });

type Call = { url: string; headers: Record<string, string>; body: Record<string, unknown> | undefined };
let calls: Call[];
let reply: (call: Call) => Response | Promise<Response>;
let api: typeof import('@/lib/api');
let expired: ReturnType<typeof vi.fn<() => void>>;

beforeEach(async () => {
  calls = [];
  saved = { clinic: CLINIC, tokens: tokens(1) };
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const call = { url, headers: init.headers as Record<string, string>, body: init.body ? JSON.parse(init.body as string) : undefined };
    calls.push(call);
    return reply(call);
  });
  vi.resetModules();
  api = await import('@/lib/api');
  expired = vi.fn<() => void>();
  api.setSessionExpiredHandler(expired);
  await api.pointToClinic(CLINIC);
});

/** Accepts only the newest access token; refresh n gives tokens n+1, once. */
function rotatingServer() {
  let current = 2;
  reply = ({ url, headers, body }) => {
    if (url.endsWith('/auth/refresh')) {
      if (body?.refreshToken !== `refresh-${current - 1}`) return denied();
      return json(200, { tokens: tokens(current++) });
    }
    return headers.Authorization === `Bearer access-${current - 1}` && current > 2 ? json(200, { ok: true }) : denied();
  };
}

describe('session', () => {
  it('sends the token in a header and never cookies', async () => {
    reply = () => json(200, {});
    await api.api.get('/x', { a: 'é&', empty: '' });
    expect(calls[0]).toMatchObject({ url: `${CLINIC}/api/x?a=%C3%A9%26`, headers: { Authorization: 'Bearer access-1', 'X-Client': 'mobile' } });
  });

  it('renews an expired session once for several requests', async () => {
    rotatingServer();
    await expect(Promise.all([api.api.get('/a'), api.api.get('/b'), api.api.get('/c')])).resolves.toHaveLength(3);
    expect(calls.filter((c) => c.url.endsWith('/auth/refresh'))).toHaveLength(1);
    expect(saved).toEqual({ clinic: CLINIC, tokens: tokens(2) });
    expect(expired).not.toHaveBeenCalled();
  });

  it('ends the session when it cannot be renewed', async () => {
    reply = denied;
    await expect(api.api.get('/a')).rejects.toMatchObject({ status: 401 });
    expect(expired).toHaveBeenCalledOnce();
    expect(saved).toBeNull();
  });

  it('keeps the session when the phone is offline or the server is down', async () => {
    reply = ({ url }) => {
      if (url.endsWith('/auth/refresh')) throw new TypeError('Network request failed');
      return denied();
    };
    await expect(api.api.get('/a')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    reply = ({ url }) => (url.endsWith('/auth/refresh') ? json(503, {}) : denied());
    await expect(api.api.get('/a')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(expired).not.toHaveBeenCalled();
    expect(saved).toEqual({ clinic: CLINIC, tokens: tokens(1) });
  });

  it('never sends one clinic’s session to another', async () => {
    await api.pointToClinic('https://two.tn');
    reply = () => json(200, {});
    await api.api.get('/x');
    expect(calls[0]!.headers).not.toHaveProperty('Authorization');
    expect(saved).toBeNull();
  });

  it('forgets the session at sign-out, even if a renewal answers later', async () => {
    let answer!: (r: Response) => void;
    reply = ({ url }) => (url.endsWith('/auth/refresh') ? new Promise((resolve) => (answer = resolve)) : json(200, {}));
    const refresh = api.refreshSession();
    await api.signOut();
    answer(json(200, { tokens: tokens(9) }));
    await expect(refresh).resolves.toBe('expired');
    expect(api.hasSession()).toBe(false);
    expect(saved).toBeNull();
    expect(calls.at(-1)).toMatchObject({ url: `${CLINIC}/api/auth/logout`, body: { refreshToken: 'refresh-1' } });
  });

  it('says when the clinic’s server is too old for the app', async () => {
    reply = () => json(200, { user: {} });
    await expect(api.signIn('a@b.tn', 'x')).rejects.toMatchObject({ code: 'SERVER_OUTDATED' });
  });
});
