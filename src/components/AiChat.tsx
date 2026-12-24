import { useEffect, useRef, useState } from 'react';
import { CalendarClock, ChartPie, FileText, MessageCircle, Send, TrendingDown, X } from 'lucide-react';
import { ChatButton } from './ChatButton';
import { IconTile } from './IconTile';
import { SwitchRow } from './SwitchRow';
import { FILL } from '../lib/moneyColors';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface AiChatProps {
  /** Called when a question is sent, so the AI always gets the latest numbers. */
  getData: () => string;
  getIdToken: () => Promise<string>;
  /** Opens the chat and asks this. Each new object is asked once. */
  request: { question: string } | null;
  /** Fills the screen under the header, for the section in the menu. */
  asPage: boolean;
  onHome: boolean;
  /** The person's choice to have the round button on Home. */
  chatButton: boolean;
  onChatButton: (show: boolean) => void;
}

const IDEAS = [
  { text: "Give me this month's report", icon: FileText, fill: FILL.balance },
  { text: 'How much is left after all EMIs?', icon: CalendarClock, fill: FILL.later },
  { text: 'Help me plan my money this month', icon: ChartPie, fill: FILL.in },
  { text: 'Where can I spend less?', icon: TrendingDown, fill: FILL.out },
];

const ERRORS: Record<number, string> = {
  401: 'Please sign out and sign in again.',
  403: 'The AI chat only works for the owner of this app.',
  429: 'The free AI limit is used up for now. Please try again later.',
  501: "The AI chat isn't set up yet. Add GROQ_API_KEY in Vercel, then redeploy.",
};

/** The AI helper. The section and the button on Home share one conversation. */
export function AiChat({ getData, getIdToken, request, asPage, onHome, chatButton, onChatButton }: AiChatProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  // The braces matter: newer Chrome returns a promise here, which React would run as a clean-up
  useEffect(() => {
    if (messages.length > 0) endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, waiting, error, open, asPage]);

  const ask = async (question: string) => {
    const content = question.trim();
    if (!content || waiting) return;
    const next: Message[] = [...messages, { role: 'user', content }];
    setMessages(next);
    setDraft('');
    setError('');
    setWaiting(true);
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await getIdToken()}` },
        body: JSON.stringify({ messages: next.slice(-8), data: getData() }),
      });
      if (!response.ok) {
        setError(ERRORS[response.status] ?? "The AI couldn't answer. Please try again.");
        return;
      }
      const { reply } = (await response.json()) as { reply: string };
      setMessages([...next, { role: 'assistant', content: reply }]);
    } catch (err) {
      console.error('AI chat failed:', err);
      setError("Couldn't reach the AI. Check your internet and try again.");
    } finally {
      setWaiting(false);
    }
  };

  const asked = useRef<AiChatProps['request']>(null);
  useEffect(() => {
    if (!request || asked.current === request) return;
    asked.current = request;
    setOpen(true);
    void ask(request.question);
  });

  const conversation = (
    <>
      <div className="flex-1 overflow-y-auto p-4 space-y-3" aria-live="polite">
        {messages.length === 0 && (
          <div className="space-y-2">
            <p className="text-sm text-neutral-600">Hi, I'm Paisa. Ask me anything about the money you saved here.</p>
            {IDEAS.map(({ text, icon, fill }) => (
              <button
                key={text}
                type="button"
                onClick={() => ask(text)}
                className="w-full px-3 py-2.5 flex items-center gap-3 text-left text-sm font-medium text-brand bg-brand-soft rounded-2xl"
              >
                <IconTile icon={icon} fill={fill} />
                {text}
              </button>
            ))}
            <p className="pt-2 text-xs text-neutral-500">
              Your totals, names and latest entries are sent to Groq, the AI service, to answer you.
            </p>
          </div>
        )}
        {messages.map((message, index) => (
          <p
            key={index}
            className={`max-w-[88%] w-fit px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words rounded-2xl ${
              message.role === 'user' ? 'ml-auto' : 'bg-neutral-100 text-neutral-900'
            }`}
            style={message.role === 'user' ? { background: 'var(--color-brand)', color: 'var(--color-on-brand)' } : undefined}
          >
            {message.content}
          </p>
        ))}
        {waiting && <p className="text-sm text-neutral-500">Thinking...</p>}
        {error && (
          <p className="text-sm font-medium text-red-700" role="alert">
            {error}
          </p>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(draft);
        }}
        className="p-3 flex gap-2 border-t border-neutral-200 shrink-0"
      >
        <input
          aria-label="Your question"
          maxLength={500}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Type your question"
          className="flex-1 min-w-0 px-4 py-2 text-sm border border-neutral-200 rounded-full focus:outline-none focus:ring-2 focus:ring-brand"
        />
        <button
          type="submit"
          disabled={waiting || !draft.trim()}
          aria-label="Send"
          className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 disabled:opacity-50"
          style={{ background: 'var(--color-brand)', color: 'var(--color-on-brand)' }}
        >
          <Send className="w-5 h-5" />
        </button>
      </form>
    </>
  );

  if (asPage) {
    return (
      <section
        aria-label="Chat with Paisa"
        className="fixed z-10 inset-x-0 top-[calc(3.5rem+env(safe-area-inset-top))] bottom-[max(calc(4rem+env(safe-area-inset-bottom)),var(--keyboard,0px))] lg:left-[248px] lg:top-16 lg:bottom-0 bg-white print:hidden"
      >
        <div className="h-full max-w-3xl mx-auto flex flex-col">
          <div className="shrink-0 border-b border-neutral-200">
            <SwitchRow
              label="Show the chat button on Home"
              icon={MessageCircle}
              fill={FILL.balance}
              checked={chatButton}
              onToggle={() => onChatButton(!chatButton)}
            />
          </div>
          {conversation}
        </div>
      </section>
    );
  }

  if (!open) return onHome && chatButton ? <ChatButton onOpen={() => setOpen(true)} /> : null;

  return (
    <div
      className="sheet-backdrop fixed inset-0 z-50 bg-neutral-950/45 flex items-end sm:justify-end sm:p-6 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-title"
    >
      <div className="sheet w-full h-[92dvh] sm:w-96 sm:h-[36rem] sm:max-h-full bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col pb-[env(safe-area-inset-bottom)] sm:pb-0">
        <div
          className="px-5 py-3 flex items-center justify-between shrink-0"
          style={{ background: 'var(--color-brand)', color: 'var(--color-on-brand)' }}
        >
          <div>
            <h2 id="ai-title" className="font-display text-base font-semibold">
              Chat with Paisa
            </h2>
            <p className="text-xs">AI can make mistakes. Check big decisions.</p>
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close chat" className="p-2">
            <X className="w-5 h-5" />
          </button>
        </div>

        {conversation}
      </div>
    </div>
  );
}
