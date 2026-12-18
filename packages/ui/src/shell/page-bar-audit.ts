import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Static check of the panel standard. Inside the shell, the page title, description and actions live in the
 * navbar, declared with `<PageBar>`, and the same title goes to the browser tab through the route `metadata`. An
 * `<h1>` in the content, or a page that never declares the bar, is a title (and almost always the primary button)
 * loose in the body. Node only: used by each app's test.
 *
 * - `appDir`: app root (with `app/` and `components/`).
 * - `shellRoutes`: route group of the pages inside the shell.
 * - `allowH1`: files (relative to `appDir`) allowed to have an `<h1>`, each with its reason.
 * - `componentsAlias`: import prefix of the app's components (follows the tsconfig `paths`).
 * - `componentsDir`: folder those imports resolve to, relative to `appDir`.
 * - `requireMetadata`: requires `metadata` or `generateMetadata` on every page (turn off outside Next).
 */
export function auditPageBars({
  appDir,
  shellRoutes = 'app/(shell)',
  allowH1 = {},
  componentsAlias = '@/components/',
  componentsDir = 'components',
  requireMetadata = true,
}: {
  appDir: string;
  shellRoutes?: string;
  allowH1?: Record<string, string>;
  componentsAlias?: string;
  componentsDir?: string;
  requireMetadata?: boolean;
}) {
  const routeFiles = walk(join(appDir, shellRoutes));
  const pages = routeFiles.filter((f) => /[/\\]page\.tsx$/.test(f));
  const withoutBar = pages
    .filter((page) => !declaresBar(join(appDir, componentsDir), componentsAlias, page, new Set()))
    .map((f) => relative(appDir, f));
  const withoutTitle = requireMetadata
    ? pages.filter((page) => !hasRouteTitle(readFileSync(page, 'utf8'))).map((f) => relative(appDir, f))
    : [];
  const looseH1 = [...routeFiles, ...walk(join(appDir, componentsDir))]
    .filter((f) => /\.tsx$/.test(f) && !/\.test\.tsx$/.test(f))
    .filter((f) => hasH1(readFileSync(f, 'utf8')))
    .map((f) => relative(appDir, f))
    .filter((f) => !(f in allowH1));
  return { pages: pages.map((f) => relative(appDir, f)), withoutBar, withoutTitle, looseH1 };
}

/**
 * `<h1>` written by hand or by a typography component (`as="h1"`, `role="heading" aria-level={1}`). Comments do not
 * count: "no <h1>" in a comment is not a title.
 */
export function hasH1(src: string): boolean {
  const code = stripComments(src);
  return /<h1[\s>]/.test(code) || /\bas=\{?["']h1["']/.test(code) || /aria-level=\{?["']?1\b/.test(code);
}

/** Strips `/* … *\/` (JSX `{/* … *\/}` included) and trailing `// …`. Approximate, enough for the audit. */
function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:"'`])\/\/.*$/gm, '$1');
}

/** The page exports the tab title: `export const metadata` or `export (async) function generateMetadata`. */
export function hasRouteTitle(src: string): boolean {
  return /export\s+const\s+metadata\b/.test(src) || /export\s+(async\s+)?function\s+generateMetadata\b/.test(src);
}

/** The file renders `<PageBar` directly or through an app component it imports. */
function declaresBar(componentsRoot: string, alias: string, file: string, seen: Set<string>): boolean {
  if (seen.has(file)) return false;
  seen.add(file);
  const src = readFileSync(file, 'utf8');
  if (/<PageBar[\s>]/.test(src)) return true;
  const escaped = alias.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  for (const [, path] of src.matchAll(new RegExp(`from\\s+["']${escaped}([^"']+)["']`, 'g'))) {
    const target = ['.tsx', '/index.tsx'].map((ext) => join(componentsRoot, `${path}${ext}`)).find(existsSync);
    if (target && declaresBar(componentsRoot, alias, target, seen)) return true;
  }
  return false;
}

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}
