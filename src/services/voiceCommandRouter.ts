import type { NavSection } from '../types/rahbar';

export type VoiceCommandEngine = 'webspeech' | 'gemini';
export type VoiceLanguageCode = 'en' | 'hi' | 'ur' | 'ar';

export interface VoiceCommandExample {
  id: string;
  category: 'Navigation' | 'Shell Controls' | 'AI Chat' | 'Agents';
  phrase: string;
  description: string;
}

export type ParsedVoiceCommand =
  | { type: 'navigate'; section: NavSection; label: string; rawText: string }
  | { type: 'new_chat'; prompt?: string; rawText: string }
  | { type: 'toggle_sidebar'; action: 'toggle' | 'collapse' | 'expand'; rawText: string }
  | { type: 'mark_notifications_read'; rawText: string }
  | { type: 'scroll'; direction: 'up' | 'down' | 'top' | 'bottom'; rawText: string }
  | { type: 'open_help'; rawText: string }
  | { type: 'stop_listening'; rawText: string }
  | { type: 'send_to_chat'; prompt: string; rawText: string }
  | {
      type: 'orchestrate_agent';
      instruction: string;
      agentSlug?: string;
      agentLabel: string;
      rawText: string;
    }
  | { type: 'unknown'; rawText: string };

export const WAKE_PHRASES = ['hey rahbar', 'ok rahbar', 'okay rahbar', 'rahbar', 'yo rahbar'] as const;

export const VOICE_LANGUAGE_OPTIONS: { code: VoiceLanguageCode; label: string; locale: string }[] = [
  { code: 'en', label: 'EN', locale: 'en-US' },
  { code: 'hi', label: 'HI', locale: 'hi-IN' },
  { code: 'ur', label: 'UR', locale: 'ur-PK' },
  { code: 'ar', label: 'AR', locale: 'ar-SA' },
];

export const COMMAND_EXAMPLES: VoiceCommandExample[] = [
  { id: 'nav-chat', category: 'Navigation', phrase: 'Open AI Chat', description: 'Switch to the streaming AI Chat workspace' },
  { id: 'nav-agents', category: 'Navigation', phrase: 'Go to Agents', description: 'View Master Agent and specialized agents' },
  { id: 'nav-research', category: 'Navigation', phrase: 'Open Research', description: 'Jump to Research workspace' },
  { id: 'nav-creative', category: 'Navigation', phrase: 'Creative Studio kholo', description: 'Navigate using English or Hinglish' },
  { id: 'shell-newchat', category: 'Shell Controls', phrase: 'New chat', description: 'Open AI Chat and start a fresh thread' },
  { id: 'shell-sidebar', category: 'Shell Controls', phrase: 'Collapse sidebar', description: 'Toggle or resize the navigation rail' },
  { id: 'shell-notif', category: 'Shell Controls', phrase: 'Mark notifications read', description: 'Clear unread notification indicators' },
  { id: 'shell-scroll', category: 'Shell Controls', phrase: 'Scroll down', description: 'Scroll the active workspace pane' },
  { id: 'chat-ask', category: 'AI Chat', phrase: 'Ask chat explain quantum encryption simply', description: 'Forward a spoken prompt directly to AI Chat' },
  { id: 'agent-research', category: 'Agents', phrase: 'Ask research agent to summarize AI chip trends', description: 'Dispatch task to Research Agent' },
  { id: 'agent-coding', category: 'Agents', phrase: 'Tell coding agent to draft a REST auth checklist', description: 'Dispatch task to Coding Agent' },
  { id: 'agent-writing', category: 'Agents', phrase: 'Have writing agent draft a launch email', description: 'Dispatch task to Writing Agent' },
];

export function normalizeVoiceLanguage(language?: string | null): VoiceLanguageCode {
  const lower = (language ?? 'en').trim().toLowerCase();
  if (lower.startsWith('hi') || lower.includes('hindi')) return 'hi';
  if (lower.startsWith('ur') || lower.includes('urdu')) return 'ur';
  if (lower.startsWith('ar') || lower.includes('arab')) return 'ar';
  return 'en';
}

export function mapLanguageToSpeechLocale(language?: string | null): string {
  const code = normalizeVoiceLanguage(language);
  const found = VOICE_LANGUAGE_OPTIONS.find((item) => item.code === code);
  return found?.locale ?? 'en-US';
}

function cleanText(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/g, '')
    .trim();
}

export function hasWakePhrase(rawText: string): boolean {
  const lower = cleanText(rawText).toLowerCase();
  return WAKE_PHRASES.some((wake) => lower === wake || lower.startsWith(`${wake} `) || lower.startsWith(`${wake},`));
}

export function stripWakePhrase(rawText: string): string {
  const cleaned = cleanText(rawText);
  const lower = cleaned.toLowerCase();
  for (const wake of WAKE_PHRASES) {
    if (lower === wake) return '';
    if (lower.startsWith(`${wake},`) || lower.startsWith(`${wake}:`)) {
      return cleaned.slice(wake.length + 1).trim();
    }
    if (lower.startsWith(`${wake} `)) {
      return cleaned.slice(wake.length + 1).trim();
    }
  }
  return cleaned;
}

const SECTION_RULES: { section: NavSection; label: string; patterns: string[] }[] = [
  { section: 'chat', label: 'AI Chat', patterns: ['ai chat', 'chat workspace', 'chat screen', 'chat'] },
  { section: 'agents', label: 'AI Agents', patterns: ['ai agents', 'agent hub', 'agents', 'agent'] },
  { section: 'automation', label: 'Automation', patterns: ['automations', 'automation', 'workflows', 'workflow', 'schedules', 'schedule'] },
  { section: 'research', label: 'Research', patterns: ['research workspace', 'research lab', 'research'] },
  { section: 'creative', label: 'Creative Studio', patterns: ['creative studio', 'image studio', 'media studio', 'studio', 'creative'] },
  { section: 'social', label: 'Social Media', patterns: ['social media', 'social hub', 'social'] },
  { section: 'communication', label: 'Communication', patterns: ['communication', 'messages', 'inbox', 'emails', 'email'] },
  { section: 'projects', label: 'Projects', patterns: ['projects', 'project board', 'project', 'tasks', 'task queue'] },
  { section: 'files', label: 'My Files', patterns: ['my files', 'file manager', 'files', 'documents', 'docs', 'vault'] },
  { section: 'calendar', label: 'Calendar', patterns: ['calendar', 'events', 'agenda'] },
  { section: 'analytics', label: 'Analytics', patterns: ['analytics', 'usage', 'metrics', 'reports', 'stats'] },
  { section: 'connected-apps', label: 'Connected Apps', patterns: ['connected apps', 'integrations', 'apps', 'connections'] },
  { section: 'settings', label: 'Settings', patterns: ['settings', 'preferences', 'account', 'profile', 'config'] },
  { section: 'home', label: 'Home Dashboard', patterns: ['home dashboard', 'dashboard', 'command center', 'home', 'overview'] },
];

const AGENT_RULES: { slug: string; label: string; aliases: string[] }[] = [
  { slug: 'research-agent', label: 'Research Agent', aliases: ['research agent', 'researcher'] },
  { slug: 'writing-agent', label: 'Writing Agent', aliases: ['writing agent', 'writer agent', 'copywriter', 'writer'] },
  { slug: 'creative-agent', label: 'Creative Agent', aliases: ['creative agent', 'design agent', 'designer'] },
  { slug: 'video-agent', label: 'Video Agent', aliases: ['video agent', 'video editor'] },
  { slug: 'social-media-agent', label: 'Social Media Agent', aliases: ['social media agent', 'social agent'] },
  { slug: 'communication-agent', label: 'Communication Agent', aliases: ['communication agent', 'email agent', 'comms agent'] },
  { slug: 'coding-agent', label: 'Coding Agent', aliases: ['coding agent', 'code agent', 'developer agent', 'dev agent', 'coder'] },
  { slug: 'automation-agent', label: 'Automation Agent', aliases: ['automation agent', 'workflow agent'] },
  { slug: 'document-agent', label: 'Document Agent', aliases: ['document agent', 'doc agent', 'docs agent'] },
  { slug: 'data-analysis-agent', label: 'Data Analysis Agent', aliases: ['data analysis agent', 'data agent', 'analytics agent', 'analyst agent'] },
];

const NAV_VERB_PREFIX_RE = /^(?:open|go to|goto|navigate to|switch to|show|show me|take me to|launch|view|kholo|khol do|dikhao|le jao|jao|pe jao)\s+/i;
const NAV_HINDI_SUFFIX_RE = /\s+(?:kholo|khol do|open karo|dikhao|pe jao|par jao|jao|chalo)$/i;

function matchSectionTarget(candidate: string): { section: NavSection; label: string } | null {
  const norm = candidate
    .toLowerCase()
    .replace(/\b(?:the|my|page|tab|view|section|panel|screen|module)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!norm) return null;

  for (const rule of SECTION_RULES) {
    for (const pattern of rule.patterns) {
      if (norm === pattern) {
        return { section: rule.section, label: rule.label };
      }
    }
  }
  return null;
}

function parseDirectNavigation(text: string): { section: NavSection; label: string } | null {
  const strippedPrefix = text.replace(NAV_VERB_PREFIX_RE, '').trim();
  if (strippedPrefix !== text) {
    const target = matchSectionTarget(strippedPrefix);
    if (target) return target;
  }

  const strippedSuffix = text.replace(NAV_HINDI_SUFFIX_RE, '').trim();
  if (strippedSuffix !== text) {
    const target = matchSectionTarget(strippedSuffix);
    if (target) return target;
  }

  // Exact short phrase like "research" or "settings"
  if (text.split(' ').length <= 3) {
    return matchSectionTarget(text);
  }
  return null;
}

function parseAgentCommand(text: string): { agentSlug?: string; agentLabel: string; instruction: string } | null {
  const lower = text.toLowerCase();

  // Check explicit specialized agent phrasing: "ask research agent to ...", "tell coding agent ...", "run writing agent ..."
  const agentLeadRe = /^(?:ask|tell|have|command|run|dispatch|use|get|bol do|kaho)\s+(?:the\s+)?(.+?)\s+(?:to|for|about|se|ko|:)\s+(.+)$/i;
  const leadMatch = text.match(agentLeadRe);
  if (leadMatch) {
    const targetName = leadMatch[1].trim().toLowerCase();
    const instruction = leadMatch[2].trim();
    if (targetName === 'master agent' || targetName === 'rahbar' || targetName === 'agent') {
      return { agentLabel: 'Master Agent', instruction };
    }
    for (const rule of AGENT_RULES) {
      if (rule.aliases.some((alias) => targetName === alias || targetName.includes(alias))) {
        return { agentSlug: rule.slug, agentLabel: rule.label, instruction };
      }
    }
  }

  // Pattern: "<agent name>: <instruction>" or "<agent name> <instruction>"
  for (const rule of AGENT_RULES) {
    for (const alias of rule.aliases) {
      if (lower.startsWith(`${alias}: `) || lower.startsWith(`${alias} to `)) {
        const idx = lower.startsWith(`${alias}: `) ? alias.length + 2 : alias.length + 4;
        const instruction = text.slice(idx).trim();
        if (instruction) {
          return { agentSlug: rule.slug, agentLabel: rule.label, instruction };
        }
      }
    }
  }

  // Pattern: "run agent <instruction>" / "orchestrate <instruction>"
  const masterPrefixRe = /^(?:orchestrate|dispatch task|create task|run task|run master agent|ask master agent|delegate)\s+(?:to\s+)?(.+)$/i;
  const masterMatch = text.match(masterPrefixRe);
  if (masterMatch?.[1]?.trim()) {
    return { agentLabel: 'Master Agent', instruction: masterMatch[1].trim() };
  }

  return null;
}

export function parseVoiceCommand(
  rawText: string,
  options?: { requireWakePhrase?: boolean }
): ParsedVoiceCommand {
  const cleaned = cleanText(rawText);
  if (!cleaned) {
    return { type: 'unknown', rawText: rawText };
  }

  const woke = hasWakePhrase(cleaned);
  const body = stripWakePhrase(cleaned);
  const lowerBody = body.toLowerCase();

  // Always allow stop listening & help even in wake-word mode
  if (/^(?:stop listening|stop voice|turn off mic|mute mic|mic off|band karo|sunna band karo|exit voice|cancel)$/i.test(lowerBody)) {
    return { type: 'stop_listening', rawText: cleaned };
  }

  if (/^(?:voice help|show voice commands|help commands|what can i say|commands list|show commands|help)$/i.test(lowerBody)) {
    return { type: 'open_help', rawText: cleaned };
  }

  // Wake phrase spoken alone — let the caller acknowledge and wait for command
  if (!body) {
    return { type: 'unknown', rawText: cleaned };
  }

  // If wake phrase is required, still permit unambiguous direct navigation / shell commands
  const navMatch = parseDirectNavigation(body);
  if (navMatch) {
    return { type: 'navigate', section: navMatch.section, label: navMatch.label, rawText: cleaned };
  }

  // Shell control: New chat
  const newChatRe = /^(?:start\s+(?:a\s+)?new\s+chat|new\s+chat|new\s+conversation|naya\s+chat|chat\s+reset)(?:\s+(?:about|for|saying|with)\s+(.+))?$/i;
  const newChatMatch = body.match(newChatRe);
  if (newChatMatch) {
    return { type: 'new_chat', prompt: newChatMatch[1]?.trim() || undefined, rawText: cleaned };
  }

  // Shell control: Sidebar toggle/collapse/expand
  if (/^(?:collapse|hide|close|minimize)\s+(?:the\s+)?(?:sidebar|menu|nav|navigation)$/i.test(lowerBody) || /^(?:sidebar\s+(?:band|hide)\s*karo)$/i.test(lowerBody)) {
    return { type: 'toggle_sidebar', action: 'collapse', rawText: cleaned };
  }
  if (/^(?:expand|show|open)\s+(?:the\s+)?(?:sidebar|menu|nav|navigation)$/i.test(lowerBody) || /^(?:sidebar\s+kholo)$/i.test(lowerBody)) {
    return { type: 'toggle_sidebar', action: 'expand', rawText: cleaned };
  }
  if (/^(?:toggle)\s+(?:the\s+)?(?:sidebar|menu|nav|navigation)$/i.test(lowerBody)) {
    return { type: 'toggle_sidebar', action: 'toggle', rawText: cleaned };
  }

  // Shell control: Notifications
  if (/^(?:mark\s+(?:all\s+)?notifications?\s+(?:as\s+)?read|clear\s+(?:all\s+)?notifications?|read\s+all\s+notifications?|notifications?\s+clear\s+karo)$/i.test(lowerBody)) {
    return { type: 'mark_notifications_read', rawText: cleaned };
  }

  // Shell control: Scroll
  if (/^(?:scroll\s+up|move\s+up|upar\s+scroll(?:\s+karo)?|go\s+up)$/i.test(lowerBody)) {
    return { type: 'scroll', direction: 'up', rawText: cleaned };
  }
  if (/^(?:scroll\s+down|move\s+down|niche\s+scroll(?:\s+karo)?|neeche\s+scroll(?:\s+karo)?|go\s+down)$/i.test(lowerBody)) {
    return { type: 'scroll', direction: 'down', rawText: cleaned };
  }
  if (/^(?:scroll\s+(?:to\s+)?(?:the\s+)?top|back\s+to\s+top|go\s+to\s+top)$/i.test(lowerBody)) {
    return { type: 'scroll', direction: 'top', rawText: cleaned };
  }
  if (/^(?:scroll\s+(?:to\s+)?(?:the\s+)?bottom|go\s+to\s+bottom)$/i.test(lowerBody)) {
    return { type: 'scroll', direction: 'bottom', rawText: cleaned };
  }

  // In strict hands-free mode, require wake phrase before sending prompts or orchestrating agents
  if (options?.requireWakePhrase && !woke) {
    return { type: 'unknown', rawText: cleaned };
  }

  // Forward to AI Chat
  const chatPromptRe = /^(?:ask\s+chat|send\s+to\s+chat|chat\s+me\s+pucho|in\s+chat\s+ask|ask\s+ai|chat)\s+(?:to\s+)?(.+)$/i;
  const chatMatch = body.match(chatPromptRe);
  if (chatMatch?.[1]?.trim()) {
    return { type: 'send_to_chat', prompt: chatMatch[1].trim(), rawText: cleaned };
  }

  // Explicit agent orchestration
  const agentMatch = parseAgentCommand(body);
  if (agentMatch) {
    return {
      type: 'orchestrate_agent',
      agentSlug: agentMatch.agentSlug,
      agentLabel: agentMatch.agentLabel,
      instruction: agentMatch.instruction,
      rawText: cleaned,
    };
  }

  // In push-to-talk (or after wake word), treat multi-word utterances as Master Agent commands
  if (body.split(' ').length >= 2) {
    return {
      type: 'orchestrate_agent',
      agentLabel: 'Master Agent',
      instruction: body,
      rawText: cleaned,
    };
  }

  return { type: 'unknown', rawText: cleaned };
}
