import { ADMIN_PASSWORD_MAX_BYTES, ADMIN_PASSWORD_MIN_LENGTH, utf8Length } from '@repo/api-contract';

/**
 * Common passwords that pass the length rule. Short list on purpose: the length rule already removes the
 * classic leaked lists (almost all under 12 chars); this catches the obvious long ones.
 */
const COMMON = new Set([
  '123456789012',
  '1234567890123',
  '12345678901234',
  '123456789abc',
  'abcdefghijkl',
  'abc123456789',
  'qwertyuiopas',
  'qwertyuiop12',
  'qwertyuiop123',
  '1q2w3e4r5t6y',
  '1qaz2wsx3edc',
  'password1234',
  'password12345',
  'password123!',
  'passwordpassword',
  'iloveyou1234',
  'administrator',
  'administrator1',
  'admin1234567',
  'adminadmin123',
  'changeme1234',
  'letmein12345',
  'welcome12345',
  'senha1234567',
  'senhasenha12',
]);

/**
 * Returns why the password is refused, or null when it is acceptable. Rule from deploy-kit (auth, setup with
 * password): at least 12 characters and refuse common ones. Also refuses one repeated character and a
 * password that contains the account's email or its local part.
 */
export function passwordProblem(password: string, email?: string): string | null {
  if (password.length < ADMIN_PASSWORD_MIN_LENGTH) return `Use at least ${ADMIN_PASSWORD_MIN_LENGTH} characters.`;
  if (utf8Length(password) > ADMIN_PASSWORD_MAX_BYTES) return `Use at most ${ADMIN_PASSWORD_MAX_BYTES} bytes.`;
  const lower = password.toLowerCase();
  if (COMMON.has(lower) || /^(.)\1+$/.test(password)) return 'This password is too common. Choose another one.';
  if (email) {
    const normalized = email.trim().toLowerCase();
    const local = normalized.split('@')[0] ?? '';
    if (lower.includes(normalized) || (local.length >= 4 && lower.includes(local))) {
      return 'The password must not contain your email.';
    }
  }
  return null;
}
