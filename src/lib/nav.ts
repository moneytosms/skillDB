import { FileText, History, LayoutDashboard, type LucideIcon, MessageSquare, Settings, User } from 'lucide-react';

// key: second key of the `g <key>` shortcut
export const NAV_ITEMS: { to: string; label: string; icon: LucideIcon; key: string }[] = [
  { to: '/', label: 'Home', icon: LayoutDashboard, key: 'h' },
  { to: '/profile', label: 'Vault', icon: User, key: 'v' },
  { to: '/builder', label: 'Build', icon: FileText, key: 'b' },
  { to: '/chat', label: 'Coach', icon: MessageSquare, key: 'c' },
  { to: '/history', label: 'History', icon: History, key: 'y' },
  { to: '/settings', label: 'Settings', icon: Settings, key: 's' },
];
