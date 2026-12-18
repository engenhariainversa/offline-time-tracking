import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { AppShell } from '@repo/ui/shell';
import { SIDEBAR_COOKIE, sidebarDefaultOpen } from '@repo/ui/shell/sidebar-state';
import { parseTheme, THEME_COOKIE } from '@repo/ui/lib/theme';
import { Logo } from '@/components/logo';
import { api } from '@/lib/api';
import { APP_NAME } from '@/lib/app';
import { logoutAction } from '@/lib/auth-actions';
import { setThemeAction } from '../theme-actions';
import { nav } from './nav';

/**
 * Every signed-in route lives in the `(shell)` group (deploy-kit spa-app-shell). The layout reads both cookies ON
 * THE SERVER (sidebar and theme) so the first HTML already has the right width and colors. The tab title template
 * (`%s · OTT Admin`) is the root layout's `metadata` and the same one goes to the shell.
 * `api.me()` sends an expired or missing session to /login (through /logout).
 */
export default async function ShellLayout({ children }: { children: ReactNode }) {
  const [jar, { admin, company }] = await Promise.all([cookies(), api.me()]);
  return (
    <AppShell
      nav={nav}
      homeHref="/"
      appName={APP_NAME}
      titleTemplate={`%s · ${APP_NAME}`}
      logo={<Logo className="size-6" />}
      user={{ name: admin.name, email: admin.email, roleLabel: `Admin · ${company.name}` }}
      sidebarDefaultOpen={sidebarDefaultOpen(jar.get(SIDEBAR_COOKIE)?.value)}
      theme={parseTheme(jar.get(THEME_COOKIE)?.value)}
      onThemeChange={setThemeAction}
      logout={logoutAction}
    >
      {children}
    </AppShell>
  );
}
