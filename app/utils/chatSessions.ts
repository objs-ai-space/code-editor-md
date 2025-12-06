export interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: Array<{
    role: "user" | "assistant";
    content: string;
    edits?: any[];
  }>;
}

const STORAGE_KEY = "chatSessions";
const MAX_SESSIONS = 20;

export function getChatSessions(): ChatSession[] {
  if (typeof window === "undefined") return [];
  
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    return JSON.parse(stored);
  } catch {
    return [];
  }
}

export function saveChatSessions(sessions: ChatSession[]): void {
  if (typeof window === "undefined") return;
  
  try {
    // Keep only the most recent sessions
    const sorted = sessions.sort((a, b) => b.updatedAt - a.updatedAt);
    const limited = sorted.slice(0, MAX_SESSIONS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(limited));
  } catch (error) {
    console.error("Failed to save chat sessions:", error);
  }
}

export function createNewSession(): ChatSession {
  return {
    id: `session-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    title: "New Chat",
    createdAt: Date.now(),
    updatedAt: Date.now(),
    messages: [
      {
        role: "assistant",
        content: "Hello! I'm your AI coding assistant. I have access to your project files and can help you with coding tasks. How can I help you today?",
      },
    ],
  };
}

export function updateSession(
  sessionId: string,
  updates: Partial<ChatSession>
): ChatSession[] {
  const sessions = getChatSessions();
  const index = sessions.findIndex((s) => s.id === sessionId);
  
  if (index === -1) {
    // Session not found, create new one
    const newSession = { ...createNewSession(), ...updates, id: sessionId };
    sessions.push(newSession);
  } else {
    sessions[index] = {
      ...sessions[index],
      ...updates,
      updatedAt: Date.now(),
    };
  }
  
  saveChatSessions(sessions);
  return sessions;
}

export function deleteSession(sessionId: string): ChatSession[] {
  const sessions = getChatSessions().filter((s) => s.id !== sessionId);
  saveChatSessions(sessions);
  return sessions;
}

export function generateSessionTitle(messages: ChatSession["messages"]): string {
  // Generate title from first user message
  const firstUserMessage = messages.find((m) => m.role === "user");
  if (firstUserMessage) {
    const content = firstUserMessage.content.trim();
    // Take first 50 characters
    return content.length > 50 ? content.substring(0, 50) + "..." : content;
  }
  return "New Chat";
}

