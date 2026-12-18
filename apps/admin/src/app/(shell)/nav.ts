import { LayoutDashboard, MapPin, Smartphone, Users } from 'lucide-react';
import type { NavGroup } from '@repo/ui/shell/nav';

/**
 * The admin menu as data. Active by prefix (the most specific item wins); the root only on the exact route.
 * Every admin has the same permissions today, so nothing is filtered; hiding an item is never access control
 * (the API checks the session on every request).
 */
export const nav: NavGroup[] = [
  {
    items: [
      { href: '/', label: 'Overview', icon: LayoutDashboard },
      { href: '/support-points', label: 'Support points', icon: MapPin },
      { href: '/employees', label: 'Employees', icon: Users },
      { href: '/devices', label: 'Devices', icon: Smartphone },
    ],
  },
];
