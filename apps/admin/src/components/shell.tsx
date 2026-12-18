import Link from 'next/link';
import type { ReactNode } from 'react';

/** Minimal panel shell: top bar with the company name and a sign-out link. */
export function Shell({ company, adminName, children }: { company: string; adminName: string; children: ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <Link href="/" className="flex flex-col">
            <span className="font-mono text-[11px] tracking-widest text-primary uppercase">OTT Admin</span>
            <span className="font-semibold">{company}</span>
          </Link>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-text-muted">{adminName}</span>
            <a href="/logout" className="rounded-lg border border-border px-3 py-1.5 hover:bg-surface-raised">
              Sign out
            </a>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}

export function Card({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface">
      <div className="flex items-center justify-between border-b border-border px-5 py-3">
        <h2 className="font-semibold">{title}</h2>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-surface px-5 py-4">
      <p className="text-sm text-text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

export function Badge({ tone, children }: { tone: 'success' | 'muted'; children: ReactNode }) {
  const cls = tone === 'success' ? 'border-success/40 text-success' : 'border-border text-text-muted';
  return <span className={`rounded-full border px-2 py-0.5 text-xs ${cls}`}>{children}</span>;
}
