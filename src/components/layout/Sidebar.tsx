import {
  Activity,
  Bot,
  Calendar,
  Clock,
  FileText,
  FolderKanban,
  Globe,
  Home,
  Layers,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Send,
  Settings,
  Share2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { NavSection } from '../../types/rahbar';

export interface NavItemDef {
  id: NavSection;
  label: string;
  group: 'core' | 'intelligence' | 'operations';
  Icon: typeof Home;
}

export const NAV_ITEMS: NavItemDef[] = [
  { id: 'home', label: 'Home', group: 'core', Icon: Home },
  { id: 'chat', label: 'AI Chat', group: 'core', Icon: MessageSquare },
  { id: 'agents', label: 'AI Agents', group: 'core', Icon: Bot },
  { id: 'automation', label: 'Automation', group: 'core', Icon: Clock },
  { id: 'research', label: 'Research', group: 'intelligence', Icon: Globe },
  { id: 'creative', label: 'Creative Studio', group: 'intelligence', Icon: Layers },
  { id: 'social', label: 'Social Media', group: 'intelligence', Icon: Share2 },
  { id: 'communication', label: 'Communication', group: 'intelligence', Icon: Send },
  { id: 'projects', label: 'Projects', group: 'operations', Icon: FolderKanban },
  { id: 'files', label: 'My Files', group: 'operations', Icon: FileText },
  { id: 'calendar', label: 'Calendar', group: 'operations', Icon: Calendar },
  { id: 'analytics', label: 'Analytics', group: 'operations', Icon: Activity },
  { id: 'connected-apps', label: 'Connected Apps', group: 'operations', Icon: Plug },
  { id: 'settings', label: 'Settings', group: 'operations', Icon: Settings },
];

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export function Sidebar({ active, onSelect, collapsed, onToggleCollapse }: SidebarProps) {
  const { profile } = useAuth();

  const renderGroup = (groupKey: NavItemDef['group'], title: string) => {
    const items = NAV_ITEMS.filter((i) => i.group === groupKey);
    return (
      <div className="mb-5">
        {!collapsed && (
          <div className="px-3 mb-1.5 text-[11px] font-medium text-slate-500">
            {title}
          </div>
        )}
        <div className="space-y-0.5">
          {items.map((item) => {
            const Icon = item.Icon;
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-600/15 text-blue-300 border border-blue-500/25'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
                } ${collapsed ? 'justify-center px-2' : ''}`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-400' : 'text-slate-400'}`} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <aside
      className={`hidden lg:flex flex-col shrink-0 border-r border-slate-800/80 bg-[#090F1D] transition-[width] duration-200 ${
        collapsed ? 'w-16' : 'w-64'
      }`}
    >
      <div className="h-14 flex items-center justify-between px-3.5 border-b border-slate-800/80">
        {!collapsed && (
          <button
            type="button"
            onClick={() => onSelect('home')}
            className="text-base font-display font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            RAHBAR AI
          </button>
        )}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 transition-colors"
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-4">
        {renderGroup('core', 'Command & Agents')}
        {renderGroup('intelligence', 'Studios & Channels')}
        {renderGroup('operations', 'Workspace & System')}
      </nav>

      <div className="p-3 border-t border-slate-800/80">
        <button
          type="button"
          onClick={() => onSelect('settings')}
          className={`w-full flex items-center gap-2.5 p-1.5 rounded-lg hover:bg-slate-800/60 transition-colors ${
            collapsed ? 'justify-center' : ''
          }`}
        >
          <img
            src={profile?.avatarUrl || '/src/assets/images/avatar_rahbar_user_1794837240179.jpg'}
            alt={profile?.fullName || 'Workspace Owner'}
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-lg object-cover border border-slate-700/80 shrink-0"
          />
          {!collapsed && (
            <div className="min-w-0 text-left">
              <div className="text-xs font-semibold text-slate-100 truncate">
                {profile?.fullName || 'Workspace Owner'}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {profile?.email || ''}
              </div>
            </div>
          )}
        </button>
      </div>
    </aside>
  );
}
