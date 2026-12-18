/**
 * Sidebar open or collapsed: a per-browser choice, in a cookie the layout reads on the server so the first HTML
 * already has the right width (no jump). shadcn's `SidebarProvider` writes this cookie itself when toggled
 * (Ctrl/Cmd+B or the button); the name must match `SIDEBAR_COOKIE_NAME` in `components/sidebar.tsx`.
 *
 * No "use client": the layout (server) imports from here.
 */
export const SIDEBAR_COOKIE = 'sidebar_state';

export function sidebarDefaultOpen(value: string | undefined): boolean {
  return value !== 'false';
}
