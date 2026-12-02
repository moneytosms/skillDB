import { lazy, ReactNode, Suspense, useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { cn } from '../../lib/utils';
import { applyTheme } from '../../lib/theme';
import { NAV_ITEMS } from '../../lib/nav';
import { useStore } from '../../store/useStore';
import { StorageGuardBanner } from '../StorageGuardBanner';
import { VaultUnlockDialog } from '../VaultUnlockDialog';
import { CommandPalette } from './CommandPalette';
import { ShortcutsDialog } from './ShortcutsDialog';

const ExportDialog = lazy(() => import('../ExportDialog').then((m) => ({ default: m.ExportDialog })));

interface AppLayoutProps {
  children: ReactNode;
}

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

export function AppLayout({ children }: AppLayoutProps) {
  const { preferences } = useStore();
  const navigate = useNavigate();
  const [isDesktopCollapsed, setIsDesktopCollapsed] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => {
    applyTheme(preferences.theme);
    if (preferences.theme !== 'system') return;
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [preferences.theme]);

  useEffect(() => {
    let gPressedAt = 0;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (e.key === '?') {
        setShortcutsOpen(true);
      } else if (e.key === 'g') {
        gPressedAt = Date.now();
      } else if (Date.now() - gPressedAt < 1000) {
        const item = NAV_ITEMS.find((i) => i.key === e.key);
        gPressedAt = 0;
        if (item) navigate(item.to);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  return (
    <div className="flex h-screen bg-background font-sans text-foreground transition-colors duration-200 overflow-hidden">

      {/* Mobile top bar */}
      <header className="md:hidden fixed top-0 left-0 right-0 h-14 border-b border-border bg-card z-40 flex items-center justify-between px-4 no-print">
        <span className="text-lg font-bold tracking-tight font-mono">skillDB</span>
        <button
          onClick={() => setPaletteOpen(true)}
          aria-label="Open command palette"
          className="p-2 -mr-2 text-muted-foreground hover:bg-muted rounded-md"
        >
          <Search size={20} />
        </button>
      </header>

      {/* Desktop sidebar */}
      <aside className={cn(
        "hidden md:flex relative border-r border-border bg-card flex-col no-print transition-all duration-300 ease-in-out",
        isDesktopCollapsed ? "w-20" : "w-64"
      )}>
        <div className={cn(
          "p-6 border-b border-border flex items-center",
          isDesktopCollapsed ? "justify-center px-4" : "justify-between"
        )}>
          {isDesktopCollapsed ? (
            <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center text-primary-foreground font-bold font-mono text-sm">sD</div>
          ) : (
            <span className="text-xl font-bold tracking-tight font-mono truncate">skillDB</span>
          )}
        </div>

        <button
          onClick={() => setIsDesktopCollapsed(!isDesktopCollapsed)}
          aria-label={isDesktopCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="flex absolute -right-3.5 top-20 bg-card border border-border w-7 h-7 rounded-full items-center justify-center text-muted-foreground hover:text-foreground shadow-sm z-50 transition-colors"
        >
          {isDesktopCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>

        <nav aria-label="Main" className="flex-1 p-3 space-y-1.5 overflow-y-auto">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  "flex items-center px-3 py-2.5 rounded-md text-sm font-medium transition-colors",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                  isDesktopCollapsed ? "justify-center" : "justify-start"
                )
              }
              title={isDesktopCollapsed ? label : undefined}
              aria-label={isDesktopCollapsed ? label : undefined}
            >
              <Icon size={20} className={cn("flex-shrink-0", !isDesktopCollapsed && "mr-3")} />
              {!isDesktopCollapsed && <span className="whitespace-nowrap">{label}</span>}
            </NavLink>
          ))}
        </nav>

        <button
          onClick={() => setPaletteOpen(true)}
          className={cn(
            "m-3 flex items-center gap-2 rounded-md border border-border bg-secondary px-3 py-2 text-xs text-muted-foreground shadow-sm hover:text-foreground",
            isDesktopCollapsed && "justify-center"
          )}
          aria-label="Open command palette"
        >
          <Search size={14} />
          {!isDesktopCollapsed && <><span className="flex-1 text-left">Search</span><kbd className="font-mono">Ctrl K</kbd></>}
        </button>
      </aside>

      {/* Mobile bottom nav */}
      <nav aria-label="Main" className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-card grid grid-cols-6 no-print pb-[env(safe-area-inset-bottom)]">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition-colors",
                isActive ? "text-foreground" : "text-muted-foreground"
              )
            }
          >
            <Icon size={20} />
            {label}
          </NavLink>
        ))}
      </nav>

      <main className="flex-1 overflow-y-auto w-full relative pt-14 pb-20 md:pt-0 md:pb-0">
        <div className="mx-auto w-full h-full max-w-7xl">
          {children}
        </div>
      </main>

      <StorageGuardBanner />

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        onExport={() => setExportOpen(true)}
        onShortcuts={() => setShortcutsOpen(true)}
      />
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      {exportOpen && (
        <Suspense fallback={null}>
          <ExportDialog onClose={() => setExportOpen(false)} />
        </Suspense>
      )}
      <VaultUnlockDialog />
    </div>
  );
}
