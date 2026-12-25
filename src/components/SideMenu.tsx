import { useEffect, useRef } from 'react';
import {
  ArrowLeftRight,
  Bell,
  CalendarClock,
  Calculator,
  CreditCard,
  Gauge,
  HandCoins,
  Home,
  LogOut,
  MessageCircleMore,
  NotebookPen,
  Plus,
  Repeat,
  Search,
  Settings,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useBackToClose } from '../lib/pages';
import { LiveIcon } from './LiveIcon';
import { PaisaLogo } from './PaisaLogo';
import { UserAvatar } from './UserAvatar';
import type { NavTab } from '../types/finance';

interface SideMenuProps {
  name: string;
  email: string;
  photo: string | null;
  activeTab: NavTab;
  dueCount: number;
  onNavigate: (tab: NavTab) => void;
  onAdd: () => void;
  onSignOut: () => void;
  onClose: () => void;
}

/** Phone menu opened from the logo. Lists every section of the app. */
export function SideMenu({
  name,
  email,
  photo,
  activeTab,
  dueCount,
  onNavigate,
  onAdd,
  onSignOut,
  onClose,
}: SideMenuProps) {
  useBackToClose(onClose);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  const groups = [
    {
      title: 'Your money',
      items: [
        { label: 'Add Entry', icon: Plus, run: onAdd },
        { label: 'Home', icon: Home, tab: 'overview' as NavTab },
        { label: 'Chat with Paisa', icon: MessageCircleMore, tab: 'chat' as NavTab },
        { label: 'Search', icon: Search, tab: 'search' as NavTab },
        { label: 'History', icon: ArrowLeftRight, tab: 'transactions' as NavTab },
        { label: 'Reminders', icon: Bell, tab: 'pending' as NavTab },
        { label: 'Notepad', icon: NotebookPen, tab: 'notes' as NavTab },
        { label: 'People', icon: Users, tab: 'contacts' as NavTab },
      ],
    },
    {
      title: 'More',
      items: [
        { label: 'Monthly limits', icon: Gauge, tab: 'limit' as NavTab },
        { label: 'Repeating', icon: Repeat, tab: 'repeat' as NavTab },
        { label: 'EMI and loans', icon: CalendarClock, tab: 'emi' as NavTab },
        { label: 'Credit cards', icon: CreditCard, tab: 'cards' as NavTab },
        { label: 'Debts', icon: HandCoins, tab: 'debts' as NavTab },
        { label: 'Calculator', icon: Calculator, tab: 'calculator' as NavTab },
      ],
    },
    {
      title: 'You',
      items: [
        { label: 'Account & Reports', icon: UserCircle, tab: 'account' as NavTab },
        { label: 'Settings', icon: Settings, tab: 'settings' as NavTab },
      ],
    },
  ];

  const order = groups.flatMap((group) => group.items.map((item) => item.label));

  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
      <div className="absolute inset-0 bg-neutral-950/50" onClick={onClose} />
      <aside className="side-menu relative w-72 max-w-[84vw] h-full bg-white flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <div className="h-14 pl-4 pr-2 flex items-center justify-between border-b border-neutral-200 shrink-0">
          <PaisaLogo size="sm" />
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="flex items-center justify-center text-neutral-500 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-4 flex items-center gap-3 shrink-0">
          <UserAvatar photo={photo} name={name || email} className="w-12 h-12" />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-neutral-900 truncate">{name}</span>
            <span className="block text-xs text-neutral-500 truncate">{email}</span>
          </span>
        </div>

        <nav aria-label="All sections" className="flex-1 overflow-y-auto px-2 pb-2">
          {groups.map((group) => (
            <div key={group.title} className="py-2 border-t border-neutral-100">
              <p className="px-3 py-1 text-xs font-medium text-neutral-500">{group.title}</p>
              {group.items.map((item) => {
                const tab = 'tab' in item ? item.tab : undefined;
                const active = tab !== undefined && tab === activeTab;
                return (
                  <button
                    key={item.label}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      onClose();
                      if ('run' in item && item.run) item.run();
                      else if (tab) onNavigate(tab);
                    }}
                    className={`w-full min-h-11 px-3 flex items-center gap-3 text-sm font-medium rounded-xl text-left ${
                      active ? 'bg-brand text-on-brand' : 'text-neutral-700'
                    }`}
                  >
                    <LiveIcon
                      icon={item.icon}
                      move={tab ?? 'add'}
                      order={order.indexOf(item.label)}
                      once={`menu-${item.label}`}
                      className="w-5 h-5 shrink-0"
                    />
                    <span className="flex-1">{item.label}</span>
                    {tab === 'pending' && dueCount > 0 && (
                      <span className="font-mono text-xs tabular-nums">{dueCount}</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <button
          type="button"
          onClick={onSignOut}
          className="shrink-0 min-h-14 px-5 flex items-center gap-3 text-sm font-medium text-red-700 border-t border-neutral-200"
        >
          <LiveIcon icon={LogOut} move="signout" order={order.length} once="menu-signout" className="w-5 h-5" />
          Sign Out
        </button>
      </aside>
    </div>
  );
}
