'use client';

import { ChevronsUpDown, Languages, LogOut, Monitor, Moon, PanelLeft, Smartphone, Sun } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef, useState, useTransition, type ReactNode } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@repo/ui/components/avatar';
import { Button } from '@repo/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@repo/ui/components/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@repo/ui/components/sidebar';
import { Tooltip, TooltipContent, TooltipTrigger } from '@repo/ui/components/tooltip';
import { applyTheme, THEMES, type ThemePreference } from '@repo/ui/lib/theme';
import type { ShellLabels } from './labels';
import { currentHref, flatItems, type ClientNavGroup } from './nav';

export interface ShellUser {
  name: string | null;
  email: string;
  /** "Administrator", "Finance"... shown under the name. */
  roleLabel?: string;
  avatarUrl?: string;
}

export interface AppSidebarProps {
  nav: ClientNavGroup[];
  homeHref: string;
  appName: string;
  logo: ReactNode;
  user: ShellUser;
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => Promise<void>;
  locales?: { value: string; label: string }[];
  locale?: string;
  onLocaleChange?: (locale: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Shows "Mobile version" in the profile menu (only when the m. subdomain exists). */
  mobileVersionLink?: boolean;
  labels: ShellLabels;
}

/** Logo row (h-14, aligned with the topbar) with the collapse button. Collapsed: the logo is the button that opens it. */
function SidebarBrand({
  homeHref,
  appName,
  logo,
  labels,
}: Pick<AppSidebarProps, 'homeHref' | 'appName' | 'logo' | 'labels'>) {
  const { state, isMobile, toggleSidebar } = useSidebar();
  const collapsed = state === 'collapsed' && !isMobile;
  const shortcut = 'Ctrl/⌘+B';

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={labels.expand}
            onClick={toggleSidebar}
            className="mx-auto"
          >
            <span className="flex size-6 items-center justify-center">{logo}</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">{`${labels.expand} · ${shortcut}`}</TooltipContent>
      </Tooltip>
    );
  }
  return (
    <div className="flex w-full items-center gap-2">
      <Link href={homeHref} className="flex min-w-0 items-center gap-2 font-semibold">
        <span className="flex size-6 shrink-0 items-center justify-center">{logo}</span>
        <span className="truncate">{appName}</span>
      </Link>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={isMobile ? labels.close : labels.collapse}
            onClick={toggleSidebar}
            className="ml-auto text-muted-foreground"
          >
            <PanelLeft aria-hidden="true" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">{`${labels.collapse} · ${shortcut}`}</TooltipContent>
      </Tooltip>
    </div>
  );
}

function SidebarNav({ nav }: { nav: ClientNavGroup[] }) {
  const pathname = usePathname();
  const active = currentHref(pathname, flatItems(nav));
  return (
    <nav aria-label="Main">
      {nav.map((group, gi) => (
        <SidebarGroup key={group.label ?? gi}>
          {group.label && <SidebarGroupLabel>{group.label}</SidebarGroupLabel>}
          <SidebarGroupContent>
            <SidebarMenu>
              {group.items.map((item) => {
                const isActive = item.href === active;
                return (
                  <SidebarMenuItem key={item.href}>
                    {/* `tooltip` shows the label beside the item when the sidebar is collapsed. */}
                    <SidebarMenuButton asChild isActive={isActive} tooltip={item.label}>
                      <Link href={item.href} aria-current={isActive ? 'page' : undefined}>
                        {item.icon}
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ))}
    </nav>
  );
}

function initials(name: string | null, email: string): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return email.slice(0, 1).toUpperCase();
  return words
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

const THEME_ICON = { dark: Moon, light: Sun, system: Monitor } as const;

/**
 * Footer: who is signed in and the preferences (theme, language, mobile version, sign out) in one menu. Collapsed,
 * only the avatar is left; the email is the button's accessible name, so the menu stays findable.
 */
function SidebarProfile(props: AppSidebarProps) {
  const { user, labels, locales, onLocaleChange, logout } = props;
  const { isMobile } = useSidebar();
  const [theme, setTheme] = useState(props.theme);
  const [locale, setLocale] = useState(props.locale);
  const [, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const ThemeIcon = THEME_ICON[theme];

  // Optimistic: applies at once and saves the cookie next. If the server action fails, it goes back to the previous
  // theme (radio and <html>); otherwise the screen shows a theme the next server HTML would undo.
  const changeTheme = (value: string) => {
    const prev = theme;
    const next = value as ThemePreference;
    setTheme(next);
    applyTheme(next);
    startTransition(async () => {
      try {
        await props.onThemeChange(next);
      } catch {
        setTheme(prev);
        applyTheme(prev);
      }
    });
  };
  const changeLocale = (value: string) => {
    setLocale(value);
    if (onLocaleChange) startTransition(() => onLocaleChange(value));
  };

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" aria-label={user.email} className="data-[state=open]:bg-sidebar-accent">
              <Avatar className="size-8 rounded-md">
                {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" />}
                <AvatarFallback className="rounded-md">{initials(user.name, user.email)}</AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                <span className="truncate font-medium">{user.name ?? user.email}</span>
                {user.roleLabel && <span className="truncate text-xs text-muted-foreground">{user.roleLabel}</span>}
              </div>
              <ChevronsUpDown aria-hidden="true" className="ml-auto size-4 group-data-[collapsible=icon]:hidden" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
            side={isMobile ? 'bottom' : 'right'}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="font-normal">
              <span className="block truncate text-sm font-medium">{user.name ?? user.email}</span>
              <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <ThemeIcon aria-hidden="true" />
                {labels.theme}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuRadioGroup value={theme} onValueChange={changeTheme}>
                  {THEMES.map((t) => (
                    <DropdownMenuRadioItem key={t} value={t}>
                      {labels.themes[t]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            {locales && locales.length > 1 && (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <Languages aria-hidden="true" />
                  {labels.language}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuRadioGroup value={locale} onValueChange={changeLocale}>
                    {locales.map((l) => (
                      <DropdownMenuRadioItem key={l.value} value={l.value}>
                        {l.label}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            )}
            {props.mobileVersionLink && (
              <DropdownMenuItem asChild>
                {/* A real <a>: the version switch is decided by nginx, not by the router. */}
                <a href="?versao=mobile">
                  <Smartphone aria-hidden="true" />
                  {labels.mobileVersion}
                </a>
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => formRef.current?.requestSubmit()}>
              <LogOut aria-hidden="true" />
              {labels.logout}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {/* A server action needs a real form; the menu item submits it. */}
        <form ref={formRef} action={logout} className="hidden" />
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

/** Left column of every signed-in route. `collapsible="icon"`: collapsed, it becomes an icon rail. */
export function AppSidebar(props: AppSidebarProps) {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-14 flex-row items-center border-b px-2 py-0">
        <SidebarBrand homeHref={props.homeHref} appName={props.appName} logo={props.logo} labels={props.labels} />
      </SidebarHeader>
      <SidebarContent>
        <SidebarNav nav={props.nav} />
      </SidebarContent>
      <SidebarFooter>
        <SidebarProfile {...props} />
      </SidebarFooter>
    </Sidebar>
  );
}
