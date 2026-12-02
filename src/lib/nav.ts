import { Briefcase, FileText, History, LayoutDashboard, type LucideIcon, MessageSquare, ScanSearch, Settings, User } from 'lucide-react';

// key: second key of the `g <key>` shortcut
export const NAV_ITEMS: { to: string; label: string; icon: LucideIcon; key: string }[] = [
  { to: '/', label: 'Home', icon: LayoutDashboard, key: 'h' },
  { to: '/profile', label: 'Vault', icon: User, key: 'v' },
  { to: '/builder', label: 'Build', icon: FileText, key: 'b' },
  { to: '/jobs', label: 'Jobs', icon: Briefcase, key: 'j' },
  { to: '/ats', label: 'ATS', icon: ScanSearch, key: 'a' },
  { to: '/chat', label: 'Coach', icon: MessageSquare, key: 'c' },
  { to: '/history', label: 'History', icon: History, key: 'y' },
  { to: '/settings', label: 'Settings', icon: Settings, key: 's' },
];
