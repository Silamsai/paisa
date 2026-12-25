import type { ActionCard, AiAction } from './aiActions';

/** Something the AI filled in, and what happened to it. */
export interface ChatAction extends AiAction, ActionCard {
  id: string;
  status: 'waiting' | 'saving' | 'saved' | 'cancelled' | 'problem';
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  actions?: ChatAction[];
}

// Keeps the phone's storage from filling up. The oldest messages go first.
const MAX_MESSAGES = 300;

const storageKey = (uid: string) => `paisa_chat_${uid}`;

/** The chat with the AI, kept on this device only, until the person deletes it. */
export function readChat(uid: string): ChatMessage[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(storageKey(uid)) || '[]');
    if (!Array.isArray(saved)) return [];
    // The app closed while saving, so the buttons have to work again
    return (saved as ChatMessage[]).map((message) => ({
      ...message,
      actions: message.actions?.map((action) => (action.status === 'saving' ? { ...action, status: 'waiting' } : action)),
    }));
  } catch {
    return [];
  }
}

export function writeChat(uid: string, messages: ChatMessage[]) {
  try {
    if (messages.length === 0) window.localStorage.removeItem(storageKey(uid));
    else window.localStorage.setItem(storageKey(uid), JSON.stringify(messages.slice(-MAX_MESSAGES)));
  } catch {
    // Storage unavailable or full: the chat lasts until the app closes
  }
}
