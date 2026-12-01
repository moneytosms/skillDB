import type { ReactNode } from 'react';

export function SectionHeader({ title, description }: { title: string; description: ReactNode }) {
  return (
    <header className="mb-6">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <p className="text-sm text-muted-foreground mt-1 max-w-prose">{description}</p>
    </header>
  );
}

/** One labelled setting: label + help on the left, control on the right (stacks on mobile). */
export function SettingRow({ label, help, htmlFor, children }: { label: string; help?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-5 first:pt-0 last:pb-0 border-b border-border last:border-0">
      <div>
        <label htmlFor={htmlFor} className="font-medium text-sm">{label}</label>
        {help && <p className="text-sm text-muted-foreground mt-0.5">{help}</p>}
      </div>
      <div className="sm:min-w-56">{children}</div>
    </div>
  );
}
