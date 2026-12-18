import type { ReactNode } from 'react';
import { SidebarInset, SidebarProvider } from '@repo/ui/components/sidebar';
import { Toaster } from '@repo/ui/components/sonner';
import type { ThemePreference } from '@repo/ui/lib/theme';
import { AppSidebar, type ShellUser } from './app-sidebar';
import { defaultShellLabels, type ShellLabels } from './labels';
import { flatItems, type ClientNavGroup, type NavGroup } from './nav';
import { PageBarProvider } from './page-bar';
import { Topbar, type TopbarLabels } from './topbar';

export interface AppShellProps {
  nav: NavGroup[];
  homeHref: string;
  appName: string;
  /** `document.title` template, the same as the layout's `metadata.title.template`. Default: `%s · appName`. */
  titleTemplate?: string;
  logo: ReactNode;
  user: ShellUser;
  /** Read from the shadcn cookie in the layout (server): the first paint already has the right width. */
  sidebarDefaultOpen: boolean;
  /** Read from the theme cookie in the layout. */
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => Promise<void>;
  locales?: { value: string; label: string }[];
  locale?: string;
  onLocaleChange?: (locale: string) => Promise<void>;
  logout: () => Promise<void>;
  mobileVersionLink?: boolean;
  labels?: Partial<ShellLabels> & Partial<TopbarLabels>;
  children: ReactNode;
}

/**
 * The shell of every panel (app, CMS, admin): collapsible sidebar on the left, sticky topbar (navbar) with the page
 * title, description and actions, content at 100% width. SERVER component: it turns the nav icons into elements
 * here, because a component (function) cannot cross to the client as a prop.
 */
export function AppShell({ nav, sidebarDefaultOpen, labels, titleTemplate, children, ...rest }: AppShellProps) {
  const clientNav: ClientNavGroup[] = nav.map((g) => ({
    label: g.label,
    items: g.items.map(({ icon: Icon, ...item }) => ({ ...item, icon: <Icon aria-hidden="true" /> })),
  }));
  const plainNav = flatItems(nav).map(({ href, label, exact }) => ({ href, label, exact }));
  const shellLabels = { ...defaultShellLabels, ...labels };

  return (
    <SidebarProvider defaultOpen={sidebarDefaultOpen}>
      <AppSidebar nav={clientNav} labels={shellLabels} {...rest} />
      <PageBarProvider titleTemplate={titleTemplate ?? `%s · ${rest.appName}`}>
        {/* SidebarInset is the <main>. `min-w-0` lets the content shrink next to the sidebar instead of pushing the
            right margin off screen. No max-w: a panel uses the full width. */}
        <SidebarInset className="w-full min-w-0">
          <Topbar
            nav={plainNav}
            labels={{
              moreActions: labels?.moreActions ?? 'More actions',
              openMenu: labels?.openMenu ?? shellLabels.expand,
            }}
          />
          <div className="w-full min-w-0 p-4 md:px-6 md:py-6">{children}</div>
        </SidebarInset>
      </PageBarProvider>
      <Toaster />
    </SidebarProvider>
  );
}
