import { Bell, Mic, MicOff, Plus } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLiveVoice } from '../../context/LiveVoiceContext';
import { useVoiceCommands } from '../../context/VoiceCommandContext';
import { NavSection } from '../../types/rahbar';
import { LiveVoiceButton } from '../live/LiveVoiceButton';
import { NAV_ITEMS } from './Sidebar';

interface TopBarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  onNewChat: () => void;
}

export function TopBar({ active, onSelect, onNewChat }: TopBarProps) {
  const { notifications, markAllNotificationsRead } = useAuth();
  const { status, toggleListening } = useVoiceCommands();
  const { isOpen: liveOpen, status: liveStatus, startCall } = useLiveVoice();
  const [notifOpen, setNotifOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.id === active);
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const isVoiceActive = status === 'listening' || status === 'recording';
  const isVoiceBusy = status === 'transcribing' || status === 'executing';
  const isLiveActive = liveOpen && (liveStatus === 'connected' || liveStatus === 'speaking' || liveStatus === 'connecting');

  return (
    <header className="h-14 shrink-0 border-b border-slate-800/80 bg-[#070B14]/95 backdrop-blur-sm px-4 lg:px-6 flex items-center justify-between gap-8">
      {/* Zone 1: Brand / Active Workspace Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="lg:hidden font-display font-bold text-base text-slate-100 whitespace-nowrap shrink-0">
          RAHBAR AI
        </span>
        <span className="lg:hidden text-slate-600" aria-hidden="true">/</span>
        <h1 className="font-display font-semibold text-sm lg:text-base text-slate-100 truncate whitespace-nowrap">
          {currentNav?.label || 'Home'}
        </h1>
      </div>

      {/* Zone 2: Concise single-line navigation links */}
      <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
        <button
          type="button"
          onClick={() => onSelect('home')}
          className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 ${
            active === 'home' ? 'text-slate-100' : ''
          }`}
        >
          Dashboard
        </button>
        <button
          type="button"
          onClick={() => onSelect('chat')}
          className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 ${
            active === 'chat' ? 'text-slate-100' : ''
          }`}
        >
          AI Chat
        </button>
        <button
          type="button"
          onClick={() => onSelect('agents')}
          className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 ${
            active === 'agents' ? 'text-slate-100' : ''
          }`}
        >
          Agents
        </button>
        <button
          type="button"
          onClick={() => onSelect('research')}
          className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 ${
            active === 'research' ? 'text-slate-100' : ''
          }`}
        >
          Research
        </button>
      </nav>

      {/* Zone 3: Voice trigger + notification trigger + primary action */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0 relative">
        <LiveVoiceButton
          size="sm"
          active={isLiveActive}
          onClick={() => void startCall({ context: active })}
          title="Start Live Voice Call"
        />

        <button
          type="button"
          onClick={toggleListening}
          aria-label={isVoiceActive ? 'Stop voice commands' : 'Start voice commands (Alt+M)'}
          title={isVoiceActive ? 'Stop voice commands (Alt+M)' : 'Voice commands (Alt+M)'}
          className={`relative p-2 rounded-lg transition-colors ${
            isVoiceActive
              ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/50'
              : isVoiceBusy
              ? 'bg-blue-500/20 text-blue-300 ring-1 ring-blue-500/40'
              : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
          }`}
        >
          {isVoiceActive ? (
            <>
              <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              <MicOff className="w-4 h-4" />
            </>
          ) : (
            <Mic className="w-4 h-4" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setNotifOpen((v) => !v)}
          aria-label="Notifications"
          className="relative p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 transition-colors"
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-[10px] font-mono tabular-nums text-white flex items-center justify-center">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onNewChat}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Chat</span>
        </button>

        {notifOpen && (
          <div className="absolute right-0 top-12 w-80 sm:w-96 rounded-xl border border-slate-800 bg-[#0B1222] shadow-2xl z-50 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
              <span className="text-xs font-semibold text-slate-200">Notifications</span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => markAllNotificationsRead()}
                  className="text-xs text-blue-400 hover:text-blue-300"
                >
                  Mark all read
                </button>
              )}
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/70">
              {notifications.length === 0 ? (
                <div className="p-4 text-xs text-slate-400 text-center">
                  No notifications yet.
                </div>
              ) : (
                notifications.slice(0, 12).map((n) => (
                  <div
                    key={n.id}
                    className={`p-3.5 text-xs ${
                      n.isRead ? 'bg-transparent text-slate-400' : 'bg-blue-950/20 text-slate-200'
                    }`}
                  >
                    <div className="font-medium text-slate-100 mb-0.5">{n.title}</div>
                    <div className="text-slate-400 leading-relaxed">{n.message}</div>
                    <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500">
                      {new Date(n.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
