import { describe, expect, it } from 'vitest';
import { createSetupStatus, setupRedirect, type SetupState } from '../src/lib/setup-gate';

describe('setupRedirect', () => {
  const login = { loginPath: '/login' };

  it.each(['/', '/login', '/support-points/1', '/setupx'])('setup pending: %s goes to /setup', (path) => {
    expect(setupRedirect(path, 'required', login)).toBe('/setup');
  });

  it('setup pending: /setup stays', () => {
    expect(setupRedirect('/setup', 'required', login)).toBeNull();
  });

  it('setup done: /setup goes to the login and the rest goes on', () => {
    expect(setupRedirect('/setup', 'done', login)).toBe('/login');
    expect(setupRedirect('/setup/anything', 'done', login)).toBe('/login');
    expect(setupRedirect('/support-points', 'done', login)).toBeNull();
  });

  it('unknown state does not redirect', () => {
    expect(setupRedirect('/support-points', 'unknown', login)).toBeNull();
    expect(setupRedirect('/setup', 'unknown', login)).toBeNull();
  });
});

describe('createSetupStatus', () => {
  function fakeApi(answers: (boolean | 'error')[]) {
    const calls: string[] = [];
    const f = (async (url: string) => {
      calls.push(url);
      const next = answers.shift();
      if (next === 'error' || next === undefined) throw new Error('network');
      return new Response(JSON.stringify({ required: next, needsCompany: false }), { status: 200 });
    }) as unknown as typeof fetch;
    return { calls, f };
  }

  it('done is cached forever', async () => {
    const api = fakeApi([false]);
    const status = createSetupStatus({ url: 'http://api/setup/status', fetch: api.f });
    const states: SetupState[] = [await status(), await status(), await status()];
    expect(states).toEqual(['done', 'done', 'done']);
    expect(api.calls).toHaveLength(1);
  });

  it('required lasts the TTL, then asks again (true → false)', async () => {
    let clock = 0;
    const api = fakeApi([true, false]);
    const status = createSetupStatus({
      url: 'http://api/setup/status',
      fetch: api.f,
      now: () => clock,
      pendingTtlMs: 5_000,
    });
    expect(await status()).toBe('required');
    clock = 4_999;
    expect(await status()).toBe('required');
    expect(api.calls).toHaveLength(1);
    clock = 5_000;
    expect(await status()).toBe('done');
    expect(api.calls).toHaveLength(2);
  });

  it('an error becomes unknown and is not cached', async () => {
    const api = fakeApi(['error', true]);
    const status = createSetupStatus({ url: 'http://api/setup/status', fetch: api.f });
    expect(await status()).toBe('unknown');
    expect(await status()).toBe('required');
  });
});

describe('createSetupStatus without a pending cache (the admin proxy)', () => {
  it('asks again on every call while required, so the login right after setup is not sent back', async () => {
    const answers = [true, false];
    let calls = 0;
    const f = (async () => {
      calls += 1;
      return new Response(JSON.stringify({ required: answers.shift(), needsCompany: false }), { status: 200 });
    }) as unknown as typeof fetch;
    const status = createSetupStatus({ url: 'http://api/setup/status', fetch: f, pendingTtlMs: 0 });
    expect(await status()).toBe('required');
    expect(await status()).toBe('done');
    expect(calls).toBe(2);
  });
});
