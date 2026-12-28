import { MessageCircle, SquarePen, Trash2 } from 'lucide-react';
import { SwitchRow } from './SwitchRow';
import { chatTitle, type Chat } from '../lib/chatHistory';
import { FILL } from '../lib/moneyColors';
import { formatWhen } from '../lib/upi';

/** The older chats, to open again or delete. */
export function ChatList({
  chats,
  currentId,
  chatButton,
  onChatButton,
  onNew,
  onOpen,
  onDelete,
}: {
  chats: Chat[];
  currentId: string;
  chatButton: boolean;
  onChatButton: (show: boolean) => void;
  onNew: () => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="border-b border-neutral-200">
        <SwitchRow
          label="Show the chat button on Home"
          icon={MessageCircle}
          fill={FILL.balance}
          checked={chatButton}
          onToggle={() => onChatButton(!chatButton)}
        />
      </div>
      <div className="p-4">
        <button
          type="button"
          onClick={onNew}
          className="w-full py-3 flex items-center justify-center gap-2 text-sm font-semibold bg-brand text-on-brand rounded-xl"
        >
          <SquarePen className="w-4 h-4" />
          New chat
        </button>
        {chats.length === 0 ? (
          <p className="pt-4 text-sm text-neutral-600">No older chats yet.</p>
        ) : (
          <ul className="mt-3 space-y-1">
            {chats.map((chat) => {
              const title = chatTitle(chat);
              return (
                <li
                  key={chat.id}
                  className={`flex items-center rounded-xl ${chat.id === currentId ? 'bg-brand-soft' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => onOpen(chat.id)}
                    aria-current={chat.id === currentId || undefined}
                    className="flex-1 min-w-0 px-3 py-2.5 text-left"
                  >
                    <span className="block text-sm font-medium text-neutral-900 truncate">{title}</span>
                    <span className="block mt-0.5 text-xs text-neutral-500">{formatWhen(chat.updatedAt)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(chat.id)}
                    aria-label={`Delete chat: ${title}`}
                    className="w-11 h-11 flex items-center justify-center shrink-0 text-neutral-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="pt-4 text-xs text-neutral-500">Chats stay on this phone until you delete them. When there are very many, the oldest go first.</p>
      </div>
    </div>
  );
}
