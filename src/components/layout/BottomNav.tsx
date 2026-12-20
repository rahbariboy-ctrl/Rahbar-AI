import { Bot, Clock, Home, Menu, MessageSquare, X } from 'lucide-react';
import { useState } from 'react';
import { NavSection } from '../../types/rahbar';
import { NAV_ITEMS } from './Sidebar';

interface BottomNavProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
}

const PRIMARY_MOBILE: Array<{ id: NavSection; label: string; Icon: typeof Home }> = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'chat', label: 'Chat', Icon: MessageSquare },
  { id: 'agents', label: 'Agents', Icon: Bot },
  { id: 'automation', label: 'Tasks', Icon: Clock },
];

export function BottomNav({ active, onSelect }: BottomNavProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handlePick = (section: NavSection) => {
    onSelect(section);
    setDrawerOpen(false);
  };

  return (
    <>
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end">
          <div className="w-full max-h-[78vh] bg-[#0B1222] border-t border-slate-800 rounded-t-2xl p-4 overflow-y-auto">
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-800">
              <span className="font-display font-semibold text-sm text-slate-100">
                All Modules
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-100"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {NAV_ITEMS.map((item) => {
                const Icon = item.Icon;
                const isActive = active === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handlePick(item.id)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium border transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-600/15 border-blue-500/30 text-blue-300'
                        : 'bg-[#0F172A] border-slate-800/80 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-[#090F1D]/95 backdrop-blur-md border-t border-slate-800/90 flex items-center justify-around px-2">
        {PRIMARY_MOBILE.map((item) => {
          const Icon = item.Icon;
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handlePick(item.id)}
              className={`flex flex-col items-center justify-center min-w-[56px] h-11 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                isActive ? 'text-blue-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex flex-col items-center justify-center min-w-[56px] h-11 rounded-md text-[11px] font-medium text-slate-400 hover:text-slate-200 whitespace-nowrap"
        >
          <Menu className="w-4 h-4 mb-0.5" />
          <span>More</span>
        </button>
      </nav>
    </>
  );
}
