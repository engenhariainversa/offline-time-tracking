import { notFound } from 'next/navigation';
import { cache } from 'react';
import { PageBar } from '@repo/ui/shell';
import { pageMetadata, type PageHeader } from '@repo/ui/shell/page-header';
import { Section } from '@/components/section';
import { SupportPointForm } from '@/components/support-point-form';
import { api } from '@/lib/api';

type Props = { params: Promise<{ id: string }> };

const loadSupportPoint = cache(async (id: string) => {
  const { supportPoints } = await api.supportPoints();
  const supportPoint = supportPoints.find((sp) => sp.id === id);
  if (!supportPoint) notFound();
  return supportPoint;
});

async function headerFor(id: string): Promise<PageHeader> {
  const sp = await loadSupportPoint(id);
  return {
    title: `Edit ${sp.name}`,
    description: 'Name, address, time zone and status.',
    parents: [
      { label: 'Support points', href: '/support-points' },
      { label: sp.name, href: `/support-points/${sp.id}` },
    ],
  };
}

export async function generateMetadata({ params }: Props) {
  return pageMetadata(await headerFor((await params).id));
}

export default async function EditSupportPointPage({ params }: Props) {
  const { id } = await params;
  const [header, supportPoint] = await Promise.all([headerFor(id), loadSupportPoint(id)]);
  return (
    <>
      <PageBar {...header} />
      <Section title="Details">
        <SupportPointForm supportPoint={supportPoint} />
      </Section>
    </>
  );
}
