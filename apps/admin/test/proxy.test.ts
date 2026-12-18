import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import type { SetupState } from '../src/lib/setup-gate';
import { setupProxy } from '../src/proxy';

const run = (state: SetupState, path: string) =>
  setupProxy(async () => state)(new NextRequest(`https://ott-admin.example.com${path}`));
const location = async (state: SetupState, path: string) => (await run(state, path)).headers.get('location');

describe('admin proxy: first admin', () => {
  it.each(['/', '/login', '/support-points/1'])('setup pending: %s goes to /setup', async (path) => {
    expect(await location('required', path)).toBe('https://ott-admin.example.com/setup');
  });

  it('setup pending: /setup opens', async () => {
    expect(await location('required', '/setup')).toBeNull();
  });

  it('setup done: /setup goes to the login; the login and the panel go on', async () => {
    expect(await location('done', '/setup')).toBe('https://ott-admin.example.com/login');
    expect(await location('done', '/login')).toBeNull();
    expect(await location('done', '/')).toBeNull();
  });

  it('API down (unknown): no redirect to /setup', async () => {
    expect(await location('unknown', '/login')).toBeNull();
  });
});
