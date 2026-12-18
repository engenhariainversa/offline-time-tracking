'use server';

import { cookies } from 'next/headers';
import { parseTheme, THEME_COOKIE, THEME_COOKIE_MAX_AGE, type ThemePreference } from '@repo/ui/lib/theme';

/**
 * Saves the theme preference. The client already applied it (`applyTheme`); this only makes the next server HTML
 * match. HttpOnly: only the server reads it.
 */
export async function setThemeAction(theme: ThemePreference): Promise<void> {
  (await cookies()).set(THEME_COOKIE, parseTheme(theme), {
    path: '/',
    maxAge: THEME_COOKIE_MAX_AGE,
    sameSite: 'lax',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
  });
}
