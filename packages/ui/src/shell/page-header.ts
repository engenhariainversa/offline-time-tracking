/**
 * Page header: what the page declares once and the shell shows in the navbar (topbar). No 'use client': the page
 * (a server component) uses the same object for the `<PageBar>` and for the route `metadata`, so the browser tab
 * title matches the navbar.
 *
 *   const header = { title: 'Users', description: 'Platform accounts: activate, deactivate, adjust roles.' };
 *   export const metadata = pageMetadata(header);
 *   ...
 *   <PageBar {...header}><Button>New user</Button></PageBar>
 */

export type Crumb = { label: string; href?: string };

export interface PageHeader {
  /** Page title (in the navbar, as the only `<h1>`; in the browser tab, through the layout template). */
  title: string;
  /** One short sentence. Smaller and muted in the navbar; hidden on narrow screens. */
  description?: string;
  /** Pages above this one, from the highest to the closest. On a detail page: `[{ label: 'Users', href: '/users' }]`. */
  parents?: Crumb[];
}

/** Route `metadata` / `generateMetadata` from the header: same title, same description. */
export function pageMetadata({ title, description }: PageHeader): { title: string; description?: string } {
  return description ? { title, description } : { title };
}

/** `document.title` outside Next (Vite, Electron): the same template the layout uses in `metadata`. */
export function formatDocumentTitle(title: string, template = '%s'): string {
  return template.replace('%s', title);
}
