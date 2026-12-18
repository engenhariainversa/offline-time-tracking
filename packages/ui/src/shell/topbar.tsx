'use client';

import { Ellipsis } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@repo/ui/components/button';
import { SidebarTrigger } from '@repo/ui/components/sidebar';
import { cn } from '@repo/ui/lib/utils';
import { sectionLabel, type NavItem } from './nav';
import { actionsFit } from './page-bar-fit';
import { usePageBarSlots } from './page-bar';

export interface TopbarLabels {
  moreActions: string;
  openMenu: string;
}

/**
 * Top bar of the content (navbar), same height as the logo row (h-14), sticky. Left: short breadcrumb, title and
 * description (filled by the page's `<PageBar>`). Right: ALWAYS the page actions. When the actions do not fit next
 * to the breadcrumb they become a "⋯" menu. No navigation menu here: navigation is the sidebar.
 */
export function Topbar({
  nav,
  labels = { moreActions: 'More actions', openMenu: 'Open menu' },
}: {
  /** Only href/label/exact: the topbar derives the section when the page registered no bar. */
  nav: readonly Pick<NavItem, 'href' | 'label' | 'exact'>[];
  labels?: TopbarLabels;
}) {
  const pathname = usePathname();
  const ctx = usePageBarSlots();
  const setSlot = ctx?.setSlot;
  const actions = ctx?.actions ?? null;
  const barRef = useRef<HTMLElement>(null);
  const fixedRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const [hasActions, setHasActions] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  // The "⋯" menu is open for the route where it was opened, and only while the actions are collapsed: a new route
  // or a wider bar closes it without an effect that sets state.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = collapsed && openOn === pathname;
  const setOpen = useCallback((value: boolean) => setOpenOn(value ? pathname : null), [pathname]);
  const crumbsRef = useCallback((el: HTMLElement | null) => setSlot?.('crumbs', el), [setSlot]);
  const actionsRef = useCallback((el: HTMLElement | null) => setSlot?.('actions', el), [setSlot]);

  // Measures the buttons' natural width. Collapsed, the panel stays mounted (just invisible) for that.
  useEffect(() => {
    const bar = barRef.current;
    if (!bar || !actions) return;
    const measure = () => {
      const items = Array.from(actions.querySelectorAll<HTMLElement>('[data-bar-group] > *'));
      const style = getComputedStyle(bar);
      const fixed = fixedRef.current?.offsetWidth ?? 0;
      const available = bar.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - fixed;
      setHasActions(items.length > 0);
      setCollapsed(
        !actionsFit(
          items.map((el) => el.offsetWidth),
          available,
        ),
      );
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(bar);
    const mutation = new MutationObserver(measure);
    mutation.observe(actions, { childList: true, subtree: true, characterData: true });
    return () => {
      resize.disconnect();
      mutation.disconnect();
    };
  }, [actions]);

  // An open menu closes on pick, on Escape (focus back to "⋯") and on an outside click.
  useEffect(() => {
    if (!open || !actions) return;
    const onPick = (e: MouseEvent) => {
      if ((e.target as Element).closest('button, a')) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      moreRef.current?.focus();
    };
    const onOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!actions.contains(target) && !moreRef.current?.contains(target)) setOpen(false);
    };
    actions.addEventListener('click', onPick);
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onOutside);
    return () => {
      actions.removeEventListener('click', onPick);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onOutside);
    };
  }, [open, actions, setOpen]);

  const fallback = ctx && ctx.bars === 0 ? sectionLabel(pathname, nav) : null;

  return (
    <header
      ref={barRef}
      className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4 md:px-6"
    >
      <div ref={fixedRef} className="flex shrink-0 items-center lg:hidden">
        <SidebarTrigger aria-label={labels.openMenu} className="-ml-1" />
      </div>
      <div ref={crumbsRef} className={cn('flex min-w-0 items-center gap-2', !fallback && 'flex-1')} />
      {fallback && <span className="min-w-0 flex-1 truncate text-base font-semibold">{fallback}</span>}
      <div className="relative flex shrink-0 items-center gap-2">
        {collapsed && hasActions && (
          <Button
            ref={moreRef}
            type="button"
            variant="outline"
            size="icon"
            aria-label={labels.moreActions}
            aria-expanded={open}
            aria-controls="page-actions"
            onClick={() => setOpen(!open)}
          >
            <Ellipsis aria-hidden="true" />
          </Button>
        )}
        <div
          id="page-actions"
          ref={actionsRef}
          className={cn(
            'flex items-center gap-2',
            collapsed && 'absolute top-full right-0 z-30 mt-2 flex-col items-end gap-2',
            collapsed && open && 'rounded-lg border bg-popover p-2',
            collapsed && !open && 'invisible',
          )}
        />
      </div>
    </header>
  );
}
