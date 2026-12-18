import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { auditPageBars, hasH1, hasRouteTitle } from '@repo/ui/shell/page-bar-audit';

// The admin keeps its code under src/ (app/ and components/ inside it).
const appDir = fileURLToPath(new URL('../src', import.meta.url));

/**
 * Panel standard (deploy-kit spa-app-shell), checked without a browser: every page of the (shell) group declares
 * <PageBar> (title, description and actions in the navbar), exports the same title for the tab (`metadata`) and
 * no content file has an <h1>. Login, setup and not-found live outside the shell and keep their own <h1>.
 */
describe('panel standard', () => {
  const result = auditPageBars({ appDir, shellRoutes: 'app/(shell)', allowH1: {} });

  it('finds the pages (0 means the route group was renamed)', () => {
    expect(result.pages.length).toBeGreaterThanOrEqual(3);
  });

  it('every page declares <PageBar>', () => {
    expect(result.withoutBar).toEqual([]);
  });

  it('every page exports metadata/generateMetadata with the navbar title', () => {
    expect(result.withoutTitle).toEqual([]);
  });

  it('no <h1> in the content: the title lives in the navbar', () => {
    expect(result.looseH1).toEqual([]);
  });
});

describe('audit detectors', () => {
  it('flags an <h1> written by hand or by a typography component', () => {
    expect(hasH1('<h1 className="text-2xl">Users</h1>')).toBe(true);
    expect(hasH1('<h1>Users</h1>')).toBe(true);
    expect(hasH1('<Heading as="h1">Users</Heading>')).toBe(true);
    expect(hasH1('<div role="heading" aria-level={1}>Users</div>')).toBe(true);
    expect(hasH1('<h2>Filters</h2>')).toBe(false);
    expect(hasH1('<PageBar title="Users" />')).toBe(false);
    expect(hasH1('/** The content starts without <h1>. */\n// no <h1> here\n{/* <h1>x</h1> */}')).toBe(false);
  });

  it('recognizes the route title', () => {
    expect(hasRouteTitle('export const metadata = pageMetadata(header);')).toBe(true);
    expect(hasRouteTitle('export async function generateMetadata({ params }) {}')).toBe(true);
    expect(hasRouteTitle('const metadata = {}')).toBe(false);
  });
});
