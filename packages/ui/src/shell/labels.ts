import type { ThemePreference } from '@repo/ui/lib/theme';

/*
 * Shell texts. In their own module, without 'use client': AppShell (a server component) merges them with the app's
 * `labels`. A plain value exported from a 'use client' module reaches a server component as a client reference, not
 * as the object, so `defaultShellLabels.themes` would be undefined there (the profile menu crashes on render).
 */
export interface ShellLabels {
  collapse: string;
  expand: string;
  close: string;
  theme: string;
  themes: Record<ThemePreference, string>;
  language: string;
  logout: string;
  /** Link to the other version (m. subdomain), if the app has one. */
  mobileVersion: string;
}

export const defaultShellLabels: ShellLabels = {
  collapse: 'Collapse menu',
  expand: 'Open menu',
  close: 'Close menu',
  theme: 'Theme',
  themes: { dark: 'Dark', light: 'Light', system: 'System' },
  language: 'Language',
  logout: 'Sign out',
  mobileVersion: 'Mobile version',
};
