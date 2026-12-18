import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * The menu is DATA, not JSX: the app declares groups of `{ href, label, icon }` in a `nav.ts` and the shell draws
 * them. It can be filtered by role, tested and used to derive the section label without touching a component.
 */
export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Only the exact route lights the item. The root (`/`) is always exact. */
  exact?: boolean;
}

export interface NavGroup {
  /** Group label; without one the group is just a separate block. */
  label?: string;
  items: NavItem[];
}

/**
 * Item that crosses the server → client boundary: icon already as an element. A component (function) cannot be a
 * prop of a client component coming from the server; an element can.
 */
export type ClientNavItem = Omit<NavItem, 'icon'> & { icon: ReactNode };
export type ClientNavGroup = { label?: string; items: ClientNavItem[] };

type Target = Pick<NavItem, 'href' | 'exact'>;

/** The route is the item or, when not exact, a sub-route of it. */
export function matchesPath(pathname: string, { href, exact }: Target): boolean {
  if (pathname === href) return true;
  if (exact || href === '/') return false;
  return pathname.startsWith(`${href}/`);
}

/**
 * Active item: among those matching the route, the most specific (longest href). So `/charges/recurring`, with its
 * own item, does not light `/charges` too; and `/charges/123`, without its own item, keeps `/charges` lit.
 */
export function currentHref(pathname: string, items: readonly Target[]): string | null {
  let best: string | null = null;
  for (const item of items) {
    if (matchesPath(pathname, item) && (best === null || item.href.length > best.length)) best = item.href;
  }
  return best;
}

/** Label of the current section, for the topbar when the page did not register a `<PageBar>`. */
export function sectionLabel(
  pathname: string,
  items: readonly Pick<NavItem, 'href' | 'label' | 'exact'>[],
): string | null {
  const href = currentHref(pathname, items);
  return items.find((i) => i.href === href)?.label ?? null;
}

export function flatItems<T extends { items: readonly unknown[] }>(groups: readonly T[]): T['items'][number][] {
  return groups.flatMap((g) => g.items);
}
