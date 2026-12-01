import lib from './templates/lib.typ?raw';
import standard from './templates/standard.typ?raw';

export type Template = { id: string; name: string; source: string };

// Shared helpers every template imports as "/lib.typ".
export const LIB_SOURCE = lib;

export const TEMPLATES: Template[] = [{ id: 'standard', name: 'Standard', source: standard }];

export const findTemplate = (id: string) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
