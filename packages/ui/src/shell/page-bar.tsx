'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { Fragment, createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from '@repo/ui/components/breadcrumb';
import { formatDocumentTitle, type PageHeader } from './page-header';

export type { Crumb, PageHeader } from './page-header';

type Slots = { crumbs: HTMLElement | null; actions: HTMLElement | null };
interface PageBarContextValue extends Slots {
  setSlot: (name: keyof Slots, el: HTMLElement | null) => void;
  /** How many `<PageBar>` are mounted (0 = the topbar shows the nav section). */
  bars: number;
  register: () => () => void;
  /** `document.title` template (`'%s · <App Name>'`), the same as the layout's `metadata`. */
  titleTemplate: string;
}

const PageBarContext = createContext<PageBarContextValue | null>(null);

export function usePageBarSlots(): PageBarContextValue | null {
  return useContext(PageBarContext);
}

/** Lives in the shell: holds the topbar's two slots for the pages to fill. */
export function PageBarProvider({ titleTemplate = '%s', children }: { titleTemplate?: string; children: ReactNode }) {
  const [slots, setSlots] = useState<Slots>({ crumbs: null, actions: null });
  const [bars, setBars] = useState(0);
  const setSlot = useCallback(
    (name: keyof Slots, el: HTMLElement | null) => setSlots((s) => (s[name] === el ? s : { ...s, [name]: el })),
    [],
  );
  const register = useCallback(() => {
    setBars((n) => n + 1);
    return () => setBars((n) => n - 1);
  }, []);
  const value = useMemo(
    () => ({ ...slots, setSlot, bars, register, titleTemplate }),
    [slots, setSlot, bars, register, titleTemplate],
  );
  return <PageBarContext.Provider value={value}>{children}</PageBarContext.Provider>;
}

/**
 * The page header, declared in one place and shown in the navbar (topbar):
 *
 *   <PageBar title="Users" description="Platform accounts: activate, deactivate, adjust roles.">
 *     <Button variant="outline">Export</Button>
 *     <Button>New user</Button>
 *   </PageBar>
 *
 *   <PageBar title={user.name} parents={[{ label: 'Users', href: '/users' }]}>…</PageBar>
 *
 * - Left of the navbar: short breadcrumb of the `parents` ("Users / Maria Silva") and the `title`, rendered as the
 *   ONLY `<h1>` of the screen; the `description` sits below, smaller and muted. Below `md` the description hides
 *   (it stays as the title's tooltip); below `sm` the breadcrumb becomes a back button.
 * - Right of the navbar: the children (the actions), through a portal; they keep the page's state and handlers.
 * - `document.title`: the same title through the shell's `titleTemplate`. In Next, also export
 *   `metadata = pageMetadata(header)` from the page so the server HTML already has it.
 *
 * The declarative form of `usePageHeader({ title, description, actions })`: a component, not a hook, because an
 * App Router page is a server component (hooks do not run there) and the actions need the portal. The page
 * content starts right at what matters (filters, table, form): no `<h1>`, no repeated title, no loose primary button.
 *
 * Without a provider (component test, page outside the shell) it renders in place.
 */
export function PageBar({
  title,
  description,
  parents = [],
  breadcrumbLabel = 'Breadcrumb',
  backLabel = 'Back',
  children,
}: PageHeader & {
  breadcrumbLabel?: string;
  backLabel?: string;
  children?: ReactNode;
}) {
  const ctx = usePageBarSlots();
  const register = ctx?.register;
  const titleTemplate = ctx?.titleTemplate;
  useEffect(() => register?.(), [register]);
  useEffect(() => {
    if (titleTemplate) document.title = formatDocumentTitle(title, titleTemplate);
  }, [title, titleTemplate]);

  const back = [...parents].reverse().find((c) => c.href);
  const heading = (
    <>
      {back?.href && (
        <Link
          href={back.href}
          aria-label={`${backLabel}: ${back.label}`}
          className="-ml-1 inline-flex size-9 shrink-0 items-center justify-center rounded-md hover:bg-muted sm:hidden"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
        </Link>
      )}
      {parents.length > 0 && (
        <Breadcrumb aria-label={breadcrumbLabel} className="hidden min-w-0 shrink sm:block">
          <BreadcrumbList className="flex-nowrap">
            {parents.map((c, i) => (
              <Fragment key={`${c.label}-${i}`}>
                <BreadcrumbItem className="min-w-0">
                  {c.href ? (
                    <BreadcrumbLink asChild>
                      <Link href={c.href} className="truncate">
                        {c.label}
                      </Link>
                    </BreadcrumbLink>
                  ) : (
                    <span className="truncate">{c.label}</span>
                  )}
                </BreadcrumbItem>
                <BreadcrumbSeparator />
              </Fragment>
            ))}
          </BreadcrumbList>
        </Breadcrumb>
      )}
      <div className="flex min-w-0 flex-col justify-center" title={description}>
        <h1 className="truncate text-base leading-tight font-semibold">{title}</h1>
        {description && (
          <p className="hidden truncate text-xs leading-tight text-muted-foreground md:block">{description}</p>
        )}
      </div>
    </>
  );

  if (!ctx) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">{heading}</div>
        {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
      </div>
    );
  }
  return (
    <>
      {ctx.crumbs && createPortal(heading, ctx.crumbs)}
      {children && <PageActions>{children}</PageActions>}
    </>
  );
}

/**
 * More actions for the topbar, coming from a component deeper in the page (the submit of a form that lives in the
 * bar uses `<Button type="submit" form="<id>">`). Groups in `order` order.
 */
export function PageActions({ order = 0, children }: { order?: number; children: ReactNode }) {
  const ctx = usePageBarSlots();
  if (!ctx?.actions) return null;
  return createPortal(
    <div data-bar-group="" className="flex items-center gap-2 *:shrink-0" style={{ order }}>
      {children}
    </div>,
    ctx.actions,
  );
}
