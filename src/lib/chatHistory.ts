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

export interface Chat {
  id: string;
  /** When the last message came. */
  updatedAt: number;
  messages: ChatMessage[];
}

// Keeps the phone's storage from filling up. The oldest messages and chats go first.
const MAX_MESSAGES = 300;
const MAX_ALL_MESSAGES = 1500;

const storageKey = (uid: string) => `paisa_chats_${uid}`;
/** Where the only chat was, before there could be more than one. */
const oldStorageKey = (uid: string) => `paisa_chat_${uid}`;

/** The first question, as the name of the chat. */
export const chatTitle = (chat: Chat): string =>
  chat.messages.find((message) => message.role === 'user')?.content ?? 'Chat';

function readList<T>(key: string): T[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(key) || '[]');
    return Array.isArray(saved) ? (saved as T[]) : [];
  } catch {
    return [];
  }
}

/** The chats with the AI, the newest first. Kept on this device only, until the person deletes them. */
export function readChats(uid: string): Chat[] {
  const chats = readList<Chat>(storageKey(uid)).filter((chat) => chat?.id && Array.isArray(chat.messages));
  const oldMessages = readList<ChatMessage>(oldStorageKey(uid));
  if (oldMessages.length > 0) chats.push({ id: 'first', updatedAt: Date.now(), messages: oldMessages });
  // The app closed while saving, so the buttons have to work again
  return chats.map((chat) => ({
    ...chat,
    messages: chat.messages.map((message) => ({
      ...message,
      actions: message.actions?.map((action) => (action.status === 'saving' ? { ...action, status: 'waiting' } : action)),
    })),
  }));
}

export function writeChats(uid: string, chats: Chat[]) {
  let room = MAX_ALL_MESSAGES;
  const kept: Chat[] = [];
  for (const chat of chats) {
    const messages = chat.messages.slice(-MAX_MESSAGES);
    room -= messages.length;
    if (room < 0) break;
    kept.push({ ...chat, messages });
  }
  try {
    if (kept.length === 0) window.localStorage.removeItem(storageKey(uid));
    else window.localStorage.setItem(storageKey(uid), JSON.stringify(kept));
    // Its messages are in the list now
    window.localStorage.removeItem(oldStorageKey(uid));
  } catch {
    // Storage unavailable or full: the chats last until the app closes
  }
}
