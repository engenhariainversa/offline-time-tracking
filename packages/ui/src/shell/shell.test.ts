import { describe, expect, it } from 'vitest';
import { currentHref, matchesPath, sectionLabel } from './nav';
import { actionsFit, BAR_GAP, CRUMBS_MIN_WIDTH } from './page-bar-fit';
import { formatDocumentTitle, pageMetadata } from './page-header';
import { sidebarDefaultOpen } from './sidebar-state';
import { parseTheme } from '../lib/theme';

const items = [
  { href: '/', label: 'Overview' },
  { href: '/support-points', label: 'Support points' },
  { href: '/support-points/archived', label: 'Archived' },
];

describe('nav', () => {
  it('lights the root only on the exact route', () => {
    expect(matchesPath('/', { href: '/' })).toBe(true);
    expect(matchesPath('/support-points', { href: '/' })).toBe(false);
  });

  it('picks the most specific item and keeps the parent lit on detail routes', () => {
    expect(currentHref('/support-points/123', items)).toBe('/support-points');
    expect(currentHref('/support-points/archived', items)).toBe('/support-points/archived');
    expect(currentHref('/support-pointsx', items)).toBeNull();
    expect(sectionLabel('/support-points/123', items)).toBe('Support points');
  });

  it('respects exact items', () => {
    expect(matchesPath('/a/b', { href: '/a', exact: true })).toBe(false);
  });
});

describe('page header', () => {
  it('feeds the route metadata and the document title', () => {
    expect(pageMetadata({ title: 'Overview' })).toEqual({ title: 'Overview' });
    expect(pageMetadata({ title: 'A', description: 'B', parents: [] })).toEqual({ title: 'A', description: 'B' });
    expect(formatDocumentTitle('Overview', '%s · OTT Admin')).toBe('Overview · OTT Admin');
  });
});

describe('topbar actions', () => {
  it('fit while the breadcrumb keeps its minimum width', () => {
    expect(actionsFit([], 0)).toBe(true);
    const exact = CRUMBS_MIN_WIDTH + BAR_GAP * 2 + 100 + BAR_GAP + 80;
    expect(actionsFit([100, 80], exact)).toBe(true);
    expect(actionsFit([100, 80], exact - 1)).toBe(false);
  });
});

describe('cookies read by the layout', () => {
  it('starts with the sidebar open and the dark theme', () => {
    expect(sidebarDefaultOpen(undefined)).toBe(true);
    expect(sidebarDefaultOpen('false')).toBe(false);
    expect(parseTheme(undefined)).toBe('dark');
    expect(parseTheme('light')).toBe('light');
    expect(parseTheme('system')).toBe('system');
    expect(parseTheme('neon')).toBe('dark');
  });
});
