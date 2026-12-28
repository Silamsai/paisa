import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CalendarClock,
  ChartPie,
  Check,
  CreditCard,
  FileText,
  History,
  Mic,
  Send,
  Square,
  SquarePen,
  Trash2,
  TrendingDown,
  X,
} from 'lucide-react';
import { ChatButton } from './ChatButton';
import { ChatList } from './ChatList';
import { IconTile } from './IconTile';
import { useBackToClose } from '../lib/pages';
import type { AiAction, CheckedAction } from '../lib/aiActions';
import { chatTitle, readChats, writeChats, type Chat, type ChatAction, type ChatMessage } from '../lib/chatHistory';
import { FILL } from '../lib/moneyColors';
import { useVoice } from '../lib/voice';
import type { NavTab } from '../types/finance';

interface AiChatProps {
  /** Whose chat this is. */
  uid: string;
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
  voiceLang: string;
  onOpenPage: (tab: NavTab) => void;
  /** Checks what the AI filled in, and gives the way to save it. */
  checkAction: (action: AiAction) => CheckedAction;
  onSaved: () => void;
}

const IDEAS = [
  { text: 'I want to add an EMI', icon: CalendarClock, fill: FILL.out },
  { text: 'I want to add a credit card', icon: CreditCard, fill: FILL.cards },
  { text: 'Remind me about something', icon: Bell, fill: FILL.people },
  { text: "Give me this month's report", icon: FileText, fill: FILL.balance },
  { text: 'How much is left after all EMIs?', icon: CalendarClock, fill: FILL.later },
  { text: 'Help me plan my money this month', icon: ChartPie, fill: FILL.in },
  { text: 'Where can I spend less?', icon: TrendingDown, fill: FILL.out },
];

// Short answers to "Is this right?", so saving doesn't have to go through the AI
const YES = /^(yes|yeah|yep|ok|okay|sure|correct|right|save|confirm|haan?|ha ji|avunu|sari|हाँ|हां|जी|ठीक है|అవును|సరే|ஆம்|சரி|ಹೌದು|ಸರಿ|അതെ|ശരി|हो|হ্যাঁ|হা|હા)([ ,]+(yes|ok|okay|save|save it|save them|please|ji|it))*[.!।]*$/i;
const NO = /^(no|nope|cancel|stop|don'?t save|nahi|nahin|vaddu|kaadu|नहीं|नको|नाही|వద్దు|కాదు|இல்லை|வேண்டாம்|ಬೇಡ|ಇಲ್ಲ|വേണ്ട|അല്ല|না|ના)[.!।]*$/i;

const ERRORS: Record<number, string> = {
  401: 'Please sign out and sign in again.',
  429: 'The free AI limit is used up for now. Please try again later.',
  501: "The AI chat isn't set up yet. Add GROQ_API_KEY in Vercel, then redeploy.",
};

const VOICE_TEXT = { off: '', listening: 'Listening. Speak now.', thinking: 'Thinking...', speaking: 'Tap stop to end.' };

/** What the AI filled in, for the person to check. */
function ActionBox({ action, onSave, onCancel }: { action: ChatAction; onSave: () => void; onCancel: () => void }) {
  const { title, rows, status } = action;
  return (
    <section
      aria-label={title}
      className={`max-w-sm bg-white border rounded-2xl overflow-hidden ${
        status === 'waiting' || status === 'saving' ? 'border-brand' : 'border-neutral-200'
      }`}
    >
      <h3 className="px-4 pt-3 font-display text-sm font-semibold text-neutral-900">{title}</h3>
      <dl className="px-4 py-2 space-y-1.5">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 text-sm">
            <dt className="shrink-0 text-neutral-600">{label}</dt>
            <dd className="min-w-0 text-right font-semibold text-neutral-900 whitespace-pre-wrap break-words tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {status === 'waiting' || status === 'saving' ? (
        <div className="p-3 pt-1 flex gap-2">
          <button
            type="button"
            onClick={onSave}
            disabled={status === 'saving'}
            className="flex-1 py-2.5 text-sm font-semibold bg-brand text-on-brand rounded-xl disabled:opacity-60"
          >
            {status === 'saving' ? 'Saving...' : 'Save'}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={status === 'saving'}
            className="px-4 py-2.5 text-sm font-medium text-neutral-700"
          >
            Don't save
          </button>
        </div>
      ) : (
        <p
          className={`px-4 pb-3 flex items-center gap-1.5 text-sm font-semibold ${
            status === 'saved' ? 'text-emerald-700' : 'text-neutral-600'
          }`}
        >
          {status === 'saved' && <Check className="w-4 h-4" />}
          {status === 'saved' ? 'Saved' : 'Not saved'}
        </p>
      )}
    </section>
  );
}

/** The AI helper. The section and the button on Home share the same chats. */
export function AiChat({ uid, getData, getIdToken, request, asPage, onHome, chatButton, onChatButton, voiceLang, onOpenPage, checkAction, onSaved }: AiChatProps) {
  const [open, setOpen] = useState(false);
  useBackToClose(() => setOpen(false), open && !asPage);
  const [listOpen, setListOpen] = useState(false);
  useBackToClose(() => setListOpen(false), listOpen);
  /** The newest first. A new chat comes in with its first message. */
  const [chats, setChats] = useState(() => readChats(uid));
  useEffect(() => writeChats(uid, chats), [uid, chats]);
  const [currentId, setCurrentId] = useState(() => chats[0]?.id ?? crypto.randomUUID());
  const current = chats.find((chat) => chat.id === currentId);
  const messages = current?.messages ?? [];
  const [draft, setDraft] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);
  const busy = useRef(false);
  const turn = useRef(0);

  // The braces matter: newer Chrome returns a promise here, which React would run as a clean-up
  useEffect(() => {
    if (current) endRef.current?.scrollIntoView({ block: 'end' });
  }, [current, waiting, error, open, asPage, listOpen]);

  const check = useRef(checkAction);
  const latest = useRef(chats);
  useEffect(() => {
    check.current = checkAction;
  });

  const show = (next: Chat[]) => {
    latest.current = next;
    setChats(next);
  };
  // The chat can't be changed while an answer is on its way, so answers land in the right one
  const latestMessages = () => latest.current.find((chat) => chat.id === currentId)?.messages ?? [];
  const add = (message: ChatMessage) =>
    show([
      { id: currentId, updatedAt: Date.now(), messages: [...latestMessages(), message] },
      ...latest.current.filter((chat) => chat.id !== currentId),
    ]);
  const setStatus = (id: string, status: ChatAction['status']) =>
    show(
      latest.current.map((chat) => ({
        ...chat,
        messages: chat.messages.map((message) => ({
          ...message,
          actions: message.actions?.map((action) => (action.id === id ? { ...action, status } : action)),
        })),
      })),
    );
  const waitingActions = () =>
    latestMessages().flatMap((message) => message.actions ?? []).filter((action) => action.status === 'waiting');

  const save = async (actions: ChatAction[]) => {
    setError('');
    for (const action of actions) {
      // Checked again, because the saved things may have changed since it was shown
      const checked = check.current(action);
      if ('problem' in checked) {
        setStatus(action.id, 'problem');
        setError(checked.problem);
        return false;
      }
      if (!('save' in checked)) continue;
      setStatus(action.id, 'saving');
      try {
        await checked.save();
        onSaved();
        setStatus(action.id, 'saved');
      } catch (err) {
        console.error('Saving from the chat failed:', err);
        setStatus(action.id, 'waiting');
        setError("Couldn't save. Please try again.");
        return false;
      }
    }
    return true;
  };

  /** Checks what the AI filled in. Returns its message, with a question instead when something is missing. */
  const readReply = (reply: string, filledIn: AiAction[]): ChatMessage => {
    const problems: string[] = [];
    const actions = filledIn.map((action, index): ChatAction => {
      const id = `${Date.now()}-${index}`;
      const checked = check.current(action);
      if ('problem' in checked) {
        problems.push(checked.problem);
        return { ...action, id, status: 'problem', title: '', rows: [] };
      }
      if ('open' in checked) {
        setOpen(false);
        onOpenPage(checked.open);
        return { ...action, id, status: 'saved', title: 'Opened', rows: [] };
      }
      return { ...action, id, status: 'waiting', title: checked.title, rows: checked.rows };
    });
    const ready = actions.some((action) => action.status === 'waiting');
    const words = problems.length > 0 ? problems.join('\n') : reply || (ready ? 'Is this right?' : 'Done.');
    return { role: 'assistant', content: words, actions };
  };

  /** Shows an answer, and reads it out when the person is using their voice. */
  const answer = (message: ChatMessage, byVoice: boolean) => {
    add(message);
    if (!byVoice) return;
    const cards = (message.actions ?? []).filter((action) => action.status === 'waiting');
    const details = cards.map(({ title, rows }) => [title, ...rows.map((row) => row.join(': '))].join('\n'));
    voice.speak([message.content, ...details, cards.length > 0 ? 'Say yes to save, or no.' : ''].join('\n'));
  };

  const ask = async (question: string, byVoice = false) => {
    const content = question.trim();
    if (!content || busy.current) return;
    busy.current = true;
    if (!byVoice) voice.stop();
    add({ role: 'user', content });
    setListOpen(false);
    setDraft('');
    setError('');
    setWaiting(true);
    // A question can leave the page or be stopped before its answer comes
    const mine = ++turn.current;
    const speaks = () => byVoice && mine === turn.current;
    const fail = (message: string) => {
      setError(message);
      if (byVoice) voice.stop();
    };
    try {
      const cards = waitingActions();
      if (cards.length > 0 && YES.test(content)) {
        if (await save(cards)) answer({ role: 'assistant', content: 'Saved.' }, speaks());
        else if (byVoice) voice.stop();
        return;
      }
      if (cards.length > 0 && NO.test(content)) {
        cards.forEach((card) => setStatus(card.id, 'cancelled'));
        answer({ role: 'assistant', content: 'OK, not saved. What should I change?' }, speaks());
        return;
      }
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await getIdToken()}` },
        body: JSON.stringify({
          messages: latestMessages().slice(-12).map((message) => ({
            role: message.role,
            content: message.content,
            actions: message.actions?.map(({ name, args, status }) => ({
              name,
              args,
              status: status === 'saving' ? 'waiting' : status,
            })),
          })),
          data: getData(),
        }),
      });
      if (!response.ok) {
        fail(ERRORS[response.status] ?? "The AI couldn't answer. Please try again.");
        return;
      }
      const { reply, actions = [] } = (await response.json()) as { reply: string; actions?: AiAction[] };
      const message = readReply(reply, actions);
      // The newest cards take the place of older ones that were not saved
      if (message.actions?.some((action) => action.status === 'waiting')) {
        waitingActions().forEach((card) => setStatus(card.id, 'cancelled'));
      }
      answer(message, speaks());
    } catch (err) {
      console.error('AI chat failed:', err);
      fail("Couldn't reach the AI. Check your internet and try again.");
    } finally {
      busy.current = false;
      setWaiting(false);
    }
  };

  const voice = useVoice(voiceLang, (said) => void ask(said, true), setError);
  const visible = asPage || open;
  const stopVoice = () => {
    turn.current += 1;
    voice.stop();
  };
  // Never listens or talks once the chat is closed
  const leave = useRef(stopVoice);
  useEffect(() => {
    leave.current = stopVoice;
  });
  useEffect(() => {
    if (visible) return;
    leave.current();
    setListOpen(false);
  }, [visible]);

  const openChat = (id: string) => {
    stopVoice();
    setError('');
    setCurrentId(id);
    setListOpen(false);
  };
  const newChat = () => openChat(crypto.randomUUID());
  const deleteChat = (id: string) => {
    if (!window.confirm("Delete this chat? This can't be undone. What you saved from it stays in Paisa.")) return;
    show(latest.current.filter((chat) => chat.id !== id));
    if (id !== currentId) return;
    stopVoice();
    setError('');
    setCurrentId(crypto.randomUUID());
  };
  const buttonStyle = 'w-11 h-11 flex items-center justify-center shrink-0 disabled:opacity-50';
  const chatButtons = (
    <>
      {current && !listOpen && (
        <>
          <button type="button" onClick={() => deleteChat(currentId)} disabled={waiting} aria-label="Delete chat" className={buttonStyle}>
            <Trash2 className="w-5 h-5" />
          </button>
          <button type="button" onClick={newChat} disabled={waiting} aria-label="New chat" className={buttonStyle}>
            <SquarePen className="w-5 h-5" />
          </button>
        </>
      )}
      <button
        type="button"
        onClick={() => {
          stopVoice();
          setListOpen(!listOpen);
        }}
        disabled={waiting}
        aria-label={listOpen ? 'Back to the chat' : 'Older chats'}
        className={buttonStyle}
      >
        {listOpen ? <ArrowLeft className="w-5 h-5" /> : <History className="w-5 h-5" />}
      </button>
    </>
  );

  const asked = useRef<AiChatProps['request']>(null);
  useEffect(() => {
    if (!request || asked.current === request) return;
    asked.current = request;
    setOpen(true);
    void ask(request.question);
  });

  const conversation = listOpen ? (
    <ChatList
      chats={chats}
      currentId={currentId}
      chatButton={chatButton}
      onChatButton={onChatButton}
      onNew={newChat}
      onOpen={openChat}
      onDelete={deleteChat}
    />
  ) : (
    <>
      <div className="flex-1 overflow-y-auto p-4 space-y-3" aria-live="polite">
        {messages.length === 0 && (
          <div className="space-y-2">
            <p className="text-sm text-neutral-600">Hi, I'm Paisa. Ask about your money, or tell me what to save. Type it, or tap the microphone and talk.</p>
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
              Your totals, names, notes and latest entries are sent to Groq, the AI service, to answer you. Your browser's
              maker, such as Google, turns your voice into words.
            </p>
          </div>
        )}
        {messages.map((message, index) => (
          <div key={index} className="space-y-2">
            <p
              className={`max-w-[88%] w-fit px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words rounded-2xl ${
                message.role === 'user' ? 'ml-auto' : 'bg-neutral-100 text-neutral-900'
              }`}
              style={message.role === 'user' ? { background: 'var(--color-brand)', color: 'var(--color-on-brand)' } : undefined}
            >
              {message.content}
            </p>
            {message.actions
              ?.filter((action) => action.rows.length > 0 || action.status === 'waiting')
              .map((action) => (
                <ActionBox
                  key={action.id}
                  action={action}
                  onSave={() => {
                    stopVoice();
                    void save([action]);
                  }}
                  onCancel={() => {
                    stopVoice();
                    setStatus(action.id, 'cancelled');
                  }}
                />
              ))}
          </div>
        ))}
        {waiting && <p className="text-sm text-neutral-500">Thinking...</p>}
        {error && (
          <p className="text-sm font-medium text-red-700" role="alert">
            {error}
          </p>
        )}
        <div ref={endRef} />
      </div>

      {voice.state !== 'off' && (
        <div
          className="mx-3 mb-3 p-3 flex items-center gap-3 rounded-2xl shrink-0"
          style={{ background: FILL.cards, color: '#ffffff' }}
        >
          <span className={`voice-bars ${voice.state === 'thinking' ? 'opacity-50' : ''}`} aria-hidden="true">
            <i /> <i /> <i /> <i />
          </span>
          <p className="flex-1 min-w-0 text-sm font-medium break-words" role="status">
            {voice.hearing || VOICE_TEXT[voice.state]}
          </p>
        </div>
      )}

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
          placeholder="Ask or tell me what to add"
          className="flex-1 min-w-0 px-4 py-2 text-sm border border-neutral-200 rounded-full focus:outline-none focus:ring-2 focus:ring-brand"
        />
        <button
          type="button"
          onClick={() => {
            if (voice.state !== 'off') return stopVoice();
            setError('');
            voice.start();
          }}
          disabled={waiting && voice.state === 'off'}
          aria-label={voice.state === 'off' ? 'Talk to Paisa' : 'Stop voice'}
          className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 disabled:opacity-50"
          style={{ background: voice.state === 'off' ? FILL.cards : '#dc2626', color: '#ffffff' }}
        >
          {voice.state === 'off' ? <Mic className="w-5 h-5" /> : <Square className="w-4 h-4 fill-current" />}
        </button>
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
          <div className="shrink-0 flex items-center border-b border-neutral-200">
            <h2 className="flex-1 min-w-0 px-4 py-3 text-sm font-semibold text-neutral-900 truncate">
              {listOpen ? 'Your chats' : current ? chatTitle(current) : 'New chat'}
            </h2>
            {chatButtons}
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
              {listOpen ? 'Your chats' : 'Chat with Paisa'}
            </h2>
            <p className="text-xs">AI can make mistakes. Check big decisions.</p>
          </div>
          <div className="flex items-center">
            {chatButtons}
            <button type="button" onClick={() => setOpen(false)} aria-label="Close chat" className="p-2">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {conversation}
      </div>
    </div>
  );
}
