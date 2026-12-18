import { describe, expect, it } from 'vitest';
import { passwordProblem } from '../src/auth/password-policy';
import { RateLimiter } from '../src/common/rate-limiter';
import { safeEqual, SetupToken } from '../src/setup/setup-token';

function recorder() {
  const calls: string[][] = [];
  return { calls, log: (lines: string[]) => void calls.push(lines) };
}

describe('SetupToken', () => {
  it('compares in constant time without throwing on different lengths', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('a', 'a-much-longer-value')).toBe(false);
  });

  it('env token: accepts only it and never logs it', () => {
    const { calls, log } = recorder();
    const token = new SetupToken('env-token-with-more-than-32-characters', log);
    expect(token.matches('env-token-with-more-than-32-characters')).toBe(true);
    expect(token.matches('other')).toBe(false);
    expect(token.source).toBe('env');
    expect(calls).toEqual([]);
  });

  it('no env: generates a token, prints it ONCE and keeps it', () => {
    const { calls, log } = recorder();
    const token = new SetupToken(undefined, log);
    const first = token.current();
    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(token.current()).toBe(first);
    expect(token.matches(first)).toBe(true);
    expect(token.source).toBe('generated');
    expect(calls).toHaveLength(1);
    expect(calls[0]!.join('\n')).toContain(`SETUP_TOKEN=${first}`);
  });

  it.each([undefined, null, 42, '', 'x'.repeat(257)])('refuses %p without comparing', (provided) => {
    expect(new SetupToken('env-token-with-more-than-32-characters', recorder().log).matches(provided)).toBe(false);
  });
});

describe('passwordProblem', () => {
  it.each([
    ['short', 'at least 12'],
    ['password1234', 'too common'],
    ['PASSWORD1234', 'too common'],
    ['aaaaaaaaaaaaaaaa', 'too common'],
    ['x'.repeat(73), 'at most 72'],
    ['pedro.silva-secret!', 'email'],
  ])('refuses %s', (password, reason) => {
    expect(passwordProblem(password, 'Pedro.Silva@example.com')).toContain(reason);
  });

  it('accepts a long, unusual passphrase', () => {
    expect(passwordProblem('correct horse battery staple', 'admin@example.com')).toBeNull();
  });
});

describe('RateLimiter', () => {
  it('counts per key in a fixed window and starts over after it', () => {
    let now = 0;
    const limiter = new RateLimiter(2, 1_000, () => now);
    expect(limiter.hit('a').allowed).toBe(true);
    expect(limiter.hit('a').allowed).toBe(true);
    expect(limiter.hit('a')).toMatchObject({ allowed: false, resetSeconds: 1 });
    expect(limiter.hit('b').allowed).toBe(true);
    now = 1_000;
    expect(limiter.hit('a').allowed).toBe(true);
  });
});
