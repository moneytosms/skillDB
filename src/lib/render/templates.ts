import lib from './templates/lib.typ?raw';
import standard from './templates/standard.typ?raw';
import modern from './templates/modern.typ?raw';
import executive from './templates/executive.typ?raw';
import compact from './templates/compact.typ?raw';
import primaryBox from './templates/primary-box.typ?raw';
import redAccent from './templates/red-accent.typ?raw';

export type Template = { id: string; name: string; source: string; accent?: string };

// Shared helpers every template imports as "/lib.typ".
export const LIB_SOURCE = lib;

export const TEMPLATES: Template[] = [
  { id: 'standard', name: 'Standard', source: standard },
  { id: 'modern', name: 'Modern', source: modern },
  { id: 'executive', name: 'Executive', source: executive },
  { id: 'compact', name: 'Compact', source: compact },
  { id: 'primary-box', name: 'Primary Box', source: primaryBox, accent: '#1e40af' },
  { id: 'red-accent', name: 'Red Accent', source: redAccent, accent: '#991b1b' },
];

export const findTemplate = (id: string) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
