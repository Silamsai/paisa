import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';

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
  /** For pages where the button would cover something. */
  hideButton: boolean;
}

const IDEAS = [
  "Give me this month's report",
  'How much is left after all EMIs?',
  'Help me plan my money this month',
  'Where can I spend less?',
];

const ERRORS: Record<number, string> = {
  401: 'Please sign out and sign in again.',
  403: 'The AI chat only works for the owner of this app.',
  429: 'The free AI limit is used up for now. Please try again later.',
  501: "The AI chat isn't set up yet. Add GROQ_API_KEY in Vercel, then redeploy.",
};

/** Chat button in the corner. Answers questions about the user's own Paisa data. */
export function AiChat({ getData, getIdToken, request, hideButton }: AiChatProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  // The braces matter: newer Chrome returns a promise here, which React would run as a clean-up
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, waiting, error, open]);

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

  if (!open) {
    if (hideButton) return null;
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Ask AI about my money"
        className="fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] lg:right-6 lg:bottom-6 z-30 w-14 h-14 rounded-full flex items-center justify-center shadow-lg active:scale-95 transition-transform print:hidden"
        style={{ background: '#1d4ed8', color: '#ffffff' }}
      >
        <MessageCircle className="w-6 h-6" />
      </button>
    );
  }

  return (
    <div
      className="sheet-backdrop fixed inset-0 z-50 bg-slate-950/45 flex items-end sm:justify-end sm:p-6 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-title"
    >
      <div className="sheet w-full h-[92dvh] sm:w-96 sm:h-[36rem] sm:max-h-full bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col">
        <div
          className="px-5 py-3 flex items-center justify-between shrink-0"
          style={{ background: '#1d4ed8', color: '#ffffff' }}
        >
          <div>
            <h2 id="ai-title" className="font-display text-base font-semibold">
              Ask about your money
            </h2>
            <p className="text-xs">AI can make mistakes. Check big decisions.</p>
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close chat" className="p-2">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3" aria-live="polite">
          {messages.length === 0 && (
            <div className="space-y-2">
              <p className="text-sm text-slate-600">Ask anything about the money saved in Paisa.</p>
              {IDEAS.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => ask(idea)}
                  className="block w-full px-4 py-2.5 text-left text-sm font-medium text-blue-700 bg-blue-50 rounded-2xl"
                >
                  {idea}
                </button>
              ))}
              <p className="pt-2 text-xs text-slate-500">
                Your totals, names and latest entries are sent to Groq, the AI service, to answer you.
              </p>
            </div>
          )}
          {messages.map((message, index) => (
            <p
              key={index}
              className={`max-w-[88%] w-fit px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words rounded-2xl ${
                message.role === 'user' ? 'ml-auto' : 'bg-slate-100 text-slate-900'
              }`}
              style={message.role === 'user' ? { background: '#1d4ed8', color: '#ffffff' } : undefined}
            >
              {message.content}
            </p>
          ))}
          {waiting && <p className="text-sm text-slate-500">Thinking...</p>}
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
          className="p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] flex gap-2 border-t border-slate-200 shrink-0"
        >
          <input
            aria-label="Your question"
            maxLength={500}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Type your question"
            className="flex-1 min-w-0 px-4 py-2 text-sm border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="submit"
            disabled={waiting || !draft.trim()}
            aria-label="Send"
            className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 disabled:opacity-50"
            style={{ background: '#1d4ed8', color: '#ffffff' }}
          >
            <Send className="w-5 h-5" />
          </button>
        </form>
      </div>
    </div>
  );
}
