import type { ReactNode } from 'react';
import { Shell } from '@/components/shell';
import { api } from '@/lib/api';

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const { admin, company } = await api.me();
  return (
    <Shell company={company.name} adminName={admin.name}>
      {children}
    </Shell>
  );
}
