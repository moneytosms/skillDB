import type { ComponentType } from 'react';
import { Navigate, NavLink, useParams } from 'react-router-dom';
import {
  Briefcase, Cpu, Database, FileText, Info, Key, Keyboard, MessageSquareText, Palette, Shield, SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '../lib/utils';
import General from './settings/General';
import Appearance from './settings/Appearance';
import ProvidersKeys from './settings/ProvidersKeys';
import Models from './settings/Models';
import DataPrivacy from './settings/DataPrivacy';
import Shortcuts from './settings/Shortcuts';
import About from './settings/About';
import Placeholder from './settings/Placeholder';

const soon = (title: string, description: string) => () => <Placeholder title={title} description={description} />;

export const SETTINGS_SECTIONS: { slug: string; label: string; icon: LucideIcon; Component: ComponentType }[] = [
  { slug: 'general', label: 'General', icon: SlidersHorizontal, Component: General },
  { slug: 'appearance', label: 'Appearance', icon: Palette, Component: Appearance },
  { slug: 'providers', label: 'Providers & Keys', icon: Key, Component: ProvidersKeys },
  { slug: 'models', label: 'Models', icon: Cpu, Component: Models },
  { slug: 'on-device', label: 'On-device (Beta)', icon: Database, Component: soon('On-device (Beta)', 'Run a small model fully in your browser, with no key and nothing leaving the device.') },
  { slug: 'prompts', label: 'Prompts', icon: MessageSquareText, Component: soon('Prompts', 'View, edit and reset the instructions skillDB gives the AI for each task.') },
  { slug: 'resume', label: 'Resume defaults', icon: FileText, Component: soon('Resume defaults', 'Template, font, section order and one-page settings for new resumes.') },
  { slug: 'jobs', label: 'Job tracker', icon: Briefcase, Component: soon('Job tracker', 'Stages, reminders and the default board view for your applications.') },
  { slug: 'data', label: 'Data & Privacy', icon: Shield, Component: DataPrivacy },
  { slug: 'shortcuts', label: 'Shortcuts', icon: Keyboard, Component: Shortcuts },
  { slug: 'about', label: 'About', icon: Info, Component: About },
];

export default function Settings() {
  const { section } = useParams();
  const current = SETTINGS_SECTIONS.find((s) => s.slug === section);
  if (!current) return <Navigate to="/settings/general" replace />;

  return (
    <div className="p-4 sm:p-8 max-w-5xl mx-auto">
      <h1 className="text-3xl font-bold tracking-tight mb-6">Settings</h1>
      <div className="flex flex-col md:flex-row gap-6 md:gap-10">
        <nav aria-label="Settings sections" className="md:w-52 shrink-0 flex md:flex-col gap-1 overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0 pb-2 md:pb-0">
          {SETTINGS_SECTIONS.map(({ slug, label, icon: Icon }) => (
            <NavLink
              key={slug}
              to={`/settings/${slug}`}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors',
                  isActive ? 'bg-secondary text-foreground border border-border shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-muted border border-transparent',
                )
              }
            >
              <Icon size={16} className="shrink-0" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="flex-1 min-w-0">
          <current.Component />
        </div>
      </div>
    </div>
  );
}
