import { useRef, useState } from 'react';
import { BottomNav } from './components/layout/BottomNav';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { VoiceCommandHUD } from './components/layout/VoiceCommandHUD';
import { LiveCallOverlay } from './components/live/LiveCallOverlay';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LiveVoiceProvider } from './context/LiveVoiceContext';
import { VoiceCommandProvider } from './context/VoiceCommandContext';
import { api } from './services/api';
import { NavSection } from './types/rahbar';
import { AgentsView } from './views/AgentsView';
import { AiChatView } from './views/AiChatView';
import { AnalyticsView } from './views/AnalyticsView';
import { AuthView } from './views/AuthView';
import { AutomationView } from './views/AutomationView';
import { CalendarView } from './views/CalendarView';
import { CommunicationView } from './views/CommunicationView';
import { ConnectedAppsView } from './views/ConnectedAppsView';
import { CreativeStudioView } from './views/CreativeStudioView';
import { FilesView } from './views/FilesView';
import { HomeDashboard } from './views/HomeDashboard';
import { ProjectsView } from './views/ProjectsView';
import { ResearchView } from './views/ResearchView';
import { SettingsView } from './views/SettingsView';
import { SocialMediaView } from './views/SocialMediaView';

function WorkspaceShell() {
  const { profile, loading, markAllNotificationsRead } = useAuth();
  const mainRef = useRef<HTMLElement | null>(null);
  const [active, setActive] = useState<NavSection>('home');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [pendingChatPrompt, setPendingChatPrompt] = useState<{
    text: string;
    attachmentIds?: string[];
  } | null>(null);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#070B14] text-slate-300 flex items-center justify-center text-sm">
        Initializing RAHBAR AI Operating System...
      </div>
    );
  }

  if (!profile) {
    return <AuthView />;
  }

  const handleNewChat = async (initialText?: string) => {
    try {
      const res = await api.createConversation({});
      setSelectedConvId(res.conversation.id);
      setPendingChatPrompt(initialText ? { text: initialText } : null);
      setActive('chat');
    } catch {
      if (initialText) setPendingChatPrompt({ text: initialText });
      setActive('chat');
    }
  };

  const handleOpenChatWithPrompt = (text: string, attachmentIds?: string[]) => {
    setSelectedConvId(null);
    setPendingChatPrompt({ text, attachmentIds });
    setActive('chat');
  };

  const handleOpenConversation = (conversationId: string) => {
    setSelectedConvId(conversationId);
    setActive('chat');
  };

  const handleStartProjectChat = async (projectId: string) => {
    try {
      const res = await api.createConversation({ projectId });
      setSelectedConvId(res.conversation.id);
      setActive('chat');
    } catch {
      setActive('chat');
    }
  };

  const handleToggleSidebar = (action: 'toggle' | 'collapse' | 'expand') => {
    if (action === 'collapse') setSidebarCollapsed(true);
    else if (action === 'expand') setSidebarCollapsed(false);
    else setSidebarCollapsed((c) => !c);
  };

  const handleScrollMain = (direction: 'up' | 'down' | 'top' | 'bottom') => {
    const el = mainRef.current;
    const canScrollMain = el && el.scrollHeight > el.clientHeight + 4;
    if (canScrollMain && el) {
      if (direction === 'top') el.scrollTo({ top: 0, behavior: 'smooth' });
      else if (direction === 'bottom') el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
      else el.scrollBy({ top: direction === 'down' ? 420 : -420, behavior: 'smooth' });
      return;
    }
    if (direction === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
    else if (direction === 'bottom') window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
    else window.scrollBy({ top: direction === 'down' ? 420 : -420, behavior: 'smooth' });
  };

  return (
    <LiveVoiceProvider
      activeSection={active}
      onNavigate={setActive}
      onSendToChat={(prompt) => handleOpenChatWithPrompt(prompt)}
    >
      <VoiceCommandProvider
        handlers={{
          onNavigate: setActive,
          onNewChat: handleNewChat,
          onOpenChatWithPrompt: (text) => handleOpenChatWithPrompt(text),
          onToggleSidebar: handleToggleSidebar,
          onScrollMain: handleScrollMain,
          onMarkNotificationsRead: markAllNotificationsRead,
        }}
      >
        <div className="min-h-screen bg-[#070B14] text-slate-100 flex">
          <Sidebar
            active={active}
            onSelect={setActive}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          />

          <div className="flex-1 flex flex-col min-w-0">
            <TopBar
              active={active}
              onSelect={setActive}
              onNewChat={() => void handleNewChat()}
            />

            <main ref={mainRef} className="flex-1 overflow-y-auto pb-16 lg:pb-4">
              {active === 'home' && (
                <HomeDashboard
                  onNavigate={setActive}
                  onOpenChatWithPrompt={handleOpenChatWithPrompt}
                  onOpenConversation={handleOpenConversation}
                />
              )}
              {active === 'chat' && (
                <AiChatView
                  initialConversationId={selectedConvId}
                  initialPrompt={pendingChatPrompt}
                  onConsumeInitialPrompt={() => setPendingChatPrompt(null)}
                />
              )}
              {active === 'agents' && <AgentsView />}
              {active === 'automation' && <AutomationView />}
              {active === 'research' && <ResearchView />}
              {active === 'creative' && <CreativeStudioView />}
              {active === 'social' && <SocialMediaView />}
              {active === 'communication' && <CommunicationView />}
              {active === 'projects' && (
                <ProjectsView
                  onNavigate={setActive}
                  onStartProjectChat={handleStartProjectChat}
                />
              )}
              {active === 'files' && <FilesView />}
              {active === 'calendar' && <CalendarView />}
              {active === 'analytics' && <AnalyticsView />}
              {active === 'connected-apps' && <ConnectedAppsView />}
              {active === 'settings' && <SettingsView onNavigate={setActive} />}
            </main>
          </div>

          <BottomNav active={active} onSelect={setActive} />
          <VoiceCommandHUD />
          <LiveCallOverlay />
        </div>
      </VoiceCommandProvider>
    </LiveVoiceProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <WorkspaceShell />
    </AuthProvider>
  );
}
