import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { colors } from '@repo/brand';
import { fontClassName } from '@repo/ui/fonts';
import { parseTheme, THEME_COOKIE, themeAttribute, type ThemePreference } from '@repo/ui/lib/theme';
import { APP_NAME } from '@/lib/app';
import './globals.css';

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: 'Offline Time Tracking administration',
  robots: { index: false, follow: false },
};

async function readTheme(): Promise<ThemePreference> {
  return parseTheme((await cookies()).get(THEME_COOKIE)?.value);
}

/** Browser bar (mobile) in the theme's background color; in "system", one per OS scheme. */
export async function generateViewport(): Promise<Viewport> {
  const theme = await readTheme();
  return {
    themeColor:
      theme === 'system'
        ? [
            { media: '(prefers-color-scheme: dark)', color: colors.dark.bg },
            { media: '(prefers-color-scheme: light)', color: colors.light.bg },
          ]
        : colors[theme].bg,
  };
}

/**
 * The theme comes from the cookie, read here on the server: the HTML arrives with the right `data-theme`, no flash
 * and no inline script. Without a cookie `parseTheme` returns the default (dark). The attribute is always set,
 * "system" included: without it theme.css applies the default, not the OS.
 */
export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = await readTheme();
  return (
    <html lang="en" data-theme={themeAttribute(theme)} className={fontClassName}>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
