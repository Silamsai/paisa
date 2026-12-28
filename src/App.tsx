import { Fragment, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowLeftRight,
  Bell,
  Calculator,
  CalendarClock,
  CreditCard as CardIcon,
  Gauge,
  HandCoins,
  Home,
  LogOut,
  MessageCircleMore,
  NotebookPen,
  Plus,
  Repeat,
  Search,
  Settings,
  UserCircle,
  Users,
} from 'lucide-react';
import { AiChat } from './components/AiChat';
import type { MoneyTarget } from './components/CalculatorView';
import { ImportContactsPrompt } from './components/ImportContactsPrompt';
import { LockScreen } from './components/LockScreen';
import { LiveIcon } from './components/LiveIcon';
import { LimitWarning, type LimitNews } from './components/LimitWarning';
import { WelcomeCard } from './components/WelcomeCard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OverviewView } from './components/OverviewView';
import { PaisaLogo } from './components/PaisaLogo';
import { PlanSheet } from './components/PlanSheet';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SideMenu } from './components/SideMenu';
import { TransactionModal } from './components/TransactionModal';
import { UserAvatar } from './components/UserAvatar';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import {
  addRepeated,
  buyItem,
  clearAllUserData,
  createContact,
  createTransaction,
  deleteContact,
  deleteNote,
  deleteTransaction,
  ensureUserProfile,
  importContactsBatch,
  payCard,
  payEmi,
  payPartOfDebt,
  putBackItem,
  restoreItems,
  saveNote,
  seedSampleDataForUser,
  settlePendingTransaction,
  updateContact,
  updateTransaction,
  updateUserBudget,
  type ContactInput,
  type TransactionInput,
} from './lib/firestoreService';
import type { ImportedPerson } from './lib/contactImport';
import { mergeImported } from './lib/contactMerge';
import { usePage } from './lib/pages';
import { useKeyboardSpace } from './lib/keyboard';
import { fromStoredAmount } from './lib/validation';
import { ContactPhotosContext, personKey, useContactPhotos } from './lib/contactPhotos';
import { rememberPayment, takeStartedPayment, type PayApp, type StartedPayment } from './lib/payApps';
import { checkAction } from './lib/aiActions';
import { contactsToNotes, isNoteContact, type Note, type NoteInput } from './lib/notes';
import { contactToToBuy, isReminderDue, toBuyToContact, type Purchase, type ToBuy, type ToBuyInput } from './lib/toBuy';
import { buildAiData } from './lib/aiData';
import { makeBackup, missingItems, readBackup } from './lib/backup';
import { contactToLimit, limitToContact, limitUses, type CategoryLimit } from './lib/categoryLimits';
import { downloadFile } from './lib/download';
import { lastPaidWith } from './lib/entries';
import {
  contactToQuickAdd,
  contactToRepeating,
  datesToAdd,
  quickAddToContact,
  repeatFrom,
  repeatingToContact,
  toEntry,
  type QuickAdd,
  type QuickAddInput,
  type Repeating,
  type RepeatingInput,
} from './lib/savedEntries';
import { DEBT_CATEGORY, type DebtInput } from './lib/debts';
import { contactToEmi, emiToContact, type Emi, type EmiInput } from './lib/emi';
import { shouldWarnOnce, spentInMonth } from './lib/monthlyLimit';
import { useAppLock } from './lib/appLock';
import { writeChats } from './lib/chatHistory';
import { useSettings } from './lib/settings';
import { afterCardPayment, cardTotals, cardToContact, contactToCard, type CardInput, type CreditCard } from './lib/cards';
import { monthPlan, owedItems } from './lib/owed';
import { downloadStatement } from './lib/statement';
import { hideSplash } from './lib/splash';
import { closeDoneAlerts, contactToPhone, usePhoneAlerts, type AlertPhone } from './lib/phoneAlerts';
import { currentMonthKey, formatDisplayDate, formatINR, todayIso } from './lib/upi';
import type {
  Contact,
  NavTab,
  PaymentMethod,
  Transaction,
  TransactionStatus,
  UserProfile,
} from './types/finance';

// Each page is its own file, so the app opens without waiting for all of them
const PAGES = {
  transactions: () => import('./components/TransactionsView'),
  search: () => import('./components/SearchView'),
  pending: () => import('./components/RemindersView'),
  notes: () => import('./components/NotesView'),
  contacts: () => import('./components/ContactsView'),
  cards: () => import('./components/CardsView'),
  emi: () => import('./components/EmiView'),
  repeat: () => import('./components/RepeatingView'),
  debts: () => import('./components/DebtsView'),
  limit: () => import('./components/LimitView'),
  calculator: () => import('./components/CalculatorView'),
  settings: () => import('./components/SettingsView'),
  account: () => import('./components/AccountView'),
};
const TransactionsView = lazy(() => PAGES.transactions().then((m) => ({ default: m.TransactionsView })));
const SearchView = lazy(() => PAGES.search().then((m) => ({ default: m.SearchView })));
const RemindersView = lazy(() => PAGES.pending().then((m) => ({ default: m.RemindersView })));
const NotesView = lazy(() => PAGES.notes().then((m) => ({ default: m.NotesView })));
const ContactsView = lazy(() => PAGES.contacts().then((m) => ({ default: m.ContactsView })));
const CardsView = lazy(() => PAGES.cards().then((m) => ({ default: m.CardsView })));
const EmiView = lazy(() => PAGES.emi().then((m) => ({ default: m.EmiView })));
const RepeatingView = lazy(() => PAGES.repeat().then((m) => ({ default: m.RepeatingView })));
const DebtsView = lazy(() => PAGES.debts().then((m) => ({ default: m.DebtsView })));
const LimitView = lazy(() => PAGES.limit().then((m) => ({ default: m.LimitView })));
const CalculatorView = lazy(() => PAGES.calculator().then((m) => ({ default: m.CalculatorView })));
const SettingsView = lazy(() => PAGES.settings().then((m) => ({ default: m.SettingsView })));
const AccountView = lazy(() => PAGES.account().then((m) => ({ default: m.AccountView })));
const SignInView = lazy(() => import('./components/SignInView').then((m) => ({ default: m.SignInView })));

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Home }> = [
  { id: 'overview', label: 'Home', icon: Home },
  { id: 'chat', label: 'Chat with Paisa', icon: MessageCircleMore },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'transactions', label: 'History', icon: ArrowLeftRight },
  { id: 'pending', label: 'Reminders', icon: Bell },
  { id: 'notes', label: 'Notepad', icon: NotebookPen },
  { id: 'contacts', label: 'People', icon: Users },
  { id: 'account', label: 'Account', icon: UserCircle },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'limit', label: 'Monthly limits', icon: Gauge },
  { id: 'repeat', label: 'Repeating', icon: Repeat },
  { id: 'emi', label: 'EMI and loans', icon: CalendarClock },
  { id: 'cards', label: 'Credit cards', icon: CardIcon },
  { id: 'debts', label: 'Debts', icon: HandCoins },
  { id: 'calculator', label: 'Calculator', icon: Calculator },
];

const TAB_TITLES: Record<NavTab, string> = {
  overview: 'Home',
  chat: 'Chat with Paisa',
  search: 'Search',
  transactions: 'History',
  pending: 'Reminders',
  notes: 'Notepad',
  contacts: 'People',
  account: 'Account & Reports',
  settings: 'Settings',
  limit: 'Monthly limits',
  repeat: 'Repeating',
  emi: 'EMI and loans',
  cards: 'Credit cards',
  debts: 'Debts',
  calculator: 'Calculator',
};

// Set once the import question is answered, and cleared on sign-out so it is asked again
const CONTACTS_ASKED_KEY = 'paisa_contacts_asked';

function wantsContactsPrompt(): boolean {
  try {
    return (
      window.matchMedia('(pointer: coarse)').matches && !window.localStorage.getItem(CONTACTS_ASKED_KEY)
    );
  } catch {
    return false;
  }
}

// Reports add up what is loaded, so this must stay above the number of saved entries
const MAX_TRANSACTIONS = 5000;
const MAX_CONTACTS = 2000;

function NavButton({
  tab,
  label,
  icon: Icon,
  activeTab,
  onOpen,
}: {
  tab: NavTab;
  label: string;
  icon: typeof Home;
  activeTab: NavTab;
  onOpen: (tab: NavTab) => void;
}) {
  const active = activeTab === tab;
  return (
    <button
      type="button"
      onClick={() => onOpen(tab)}
      aria-current={active ? 'page' : undefined}
      className={`min-h-[44px] flex flex-col items-center justify-center gap-1 ${
        active ? 'text-neutral-900' : 'text-neutral-500'
      }`}
    >
      <span
        className="px-3.5 py-1 rounded-full transition-colors"
        style={active ? { background: 'var(--color-brand)', color: 'var(--color-on-brand)' } : undefined}
      >
        <Icon className="w-5 h-5" />
      </span>
      <span className="text-[10px] font-medium leading-none">{label}</span>
    </button>
  );
}

function PaisaApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [emis, setEmis] = useState<Emi[]>([]);
  const [cards, setCards] = useState<CreditCard[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [toBuy, setToBuy] = useState<ToBuy[]>([]);
  const [notepadTab, setNotepadTab] = useState<'notes' | 'buy'>('notes');
  const [repeating, setRepeating] = useState<Repeating[]>([]);
  const [quickAdds, setQuickAdds] = useState<QuickAdd[]>([]);
  const [categoryLimits, setCategoryLimits] = useState<CategoryLimit[]>([]);
  // Everything saved as a contact, for the backup
  const allContacts = useRef<Contact[]>([]);
  const [planning, setPlanning] = useState(false);
  const [chatRequest, setChatRequest] = useState<{ question: string } | null>(null);
  // Null until the saved contacts have loaded, EMIs included
  const [alertPhones, setAlertPhones] = useState<AlertPhone[] | null>(null);
  const [limitNews, setLimitNews] = useState<LimitNews | null>(null);
  // Amount brought from the calculator into the EMI or debt form
  const [startAmount, setStartAmount] = useState(0);
  const [dataLoading, setDataLoading] = useState(true);
  const [askForContacts, setAskForContacts] = useState(false);
  useKeyboardSpace();

  const [activeTab, setActiveTab] = usePage();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const { settings, updateSettings } = useSettings();
  const lock = useAppLock();
  const removeLock = lock.remove;
  // Until the first right PIN nothing is drawn. Later the app stays under the lock, so a half-filled form isn't lost.
  const [opened, setOpened] = useState(!lock.locked);
  if (!opened && !lock.locked) setOpened(true);
  // Goes up when all chats are deleted, so it starts empty
  const [chatRound, setChatRound] = useState(0);
  const [payingWith, setPayingWith] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; undo?: () => void } | null>(null);

  const [modalState, setModalState] = useState<{
    open: boolean;
    mode: 'create' | 'edit' | 'settle';
    initial?: Partial<Transaction>;
  }>({ open: false, mode: 'create' });

  const showToast = useCallback((message: string, undo?: () => void) => {
    const next = { message, undo };
    setToast(next);
    window.setTimeout(
      () => {
        setToast((prev) => (prev === next ? null : prev));
      },
      undo ? 6000 : 3000,
    );
  }, []);

  useEffect(() => {
    void testConnection();
    // Left over from the removed payment screen
    try {
      window.localStorage.removeItem('paisa_active_upi_attempt');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const openPaidForm = useCallback((payment: StartedPayment | null) => {
    setPayingWith(null);
    setModalState({
      open: true,
      mode: 'create',
      initial: payment
        ? { date: payment.date, notes: `Paid with ${payment.appName}` }
        : undefined,
    });
  }, []);

  // Coming back from a UPI app opens the form to save what was paid
  useEffect(() => {
    // The sign-in page hides it itself, once its file is here
    if (authReady && user) hideSplash();
  }, [authReady, user]);

  // Gets the other pages one by one after the opening, so they are there when tapped, also offline
  const signedIn = Boolean(user);
  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      for (const load of Object.values(PAGES)) {
        if (!active) return;
        // Opening the page tries again
        await load().catch(() => undefined);
      }
    }, 2500);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [signedIn]);

  useEffect(() => {
    if (!authReady || !user) return;
    const onReturn = () => {
      if (document.visibilityState !== 'visible') return;
      const payment = takeStartedPayment();
      if (payment) openPaidForm(payment);
    };
    onReturn();
    document.addEventListener('visibilitychange', onReturn);
    return () => document.removeEventListener('visibilitychange', onReturn);
  }, [authReady, user, openPaidForm]);

  // Each screen starts at the top instead of keeping the last scroll position
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        // Signing in with Google again takes the place of the PIN
        removeLock();
        takeStartedPayment();
        setPayingWith(null);
        setMenuOpen(false);
        setProfile(null);
        setTransactions([]);
        setContacts([]);
        setEmis([]);
        setCards([]);
        setNotes([]);
        setToBuy([]);
        setRepeating([]);
        setQuickAdds([]);
        setCategoryLimits([]);
        allContacts.current = [];
        setPlanning(false);
        setChatRequest(null);
        setAlertPhones(null);
        setLimitNews(null);
        setDataLoading(false);
      }
    });
    return unsubscribe;
  }, [removeLock]);

  const uid = user?.uid ?? null;
  const { photos, savePhotos, clearPhotos } = useContactPhotos(uid);

  useEffect(() => {
    if (!authReady || !uid || !user) return;
    let active = true;
    setDataLoading(true);

    ensureUserProfile(user)
      .then((prof) => {
        if (active) setProfile(prof);
      })
      .catch((err) => {
        console.error('Failed to load profile:', err);
      });

    const txPath = `users/${uid}/transactions`;
    const txQuery = query(
      collection(db, txPath),
      where('ownerId', '==', uid),
      limit(MAX_TRANSACTIONS),
    );
    const unsubTx = onSnapshot(
      txQuery,
      (snapshot) => {
        const items: Transaction[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Transaction, 'id'>),
          amount: fromStoredAmount(d.data().amount),
        }));
        setTransactions(items);
        setDataLoading(false);
      },
      (error) => {
        setDataLoading(false);
        handleFirestoreError(error, OperationType.LIST, txPath);
      },
    );

    const contactsPath = `users/${uid}/contacts`;
    const contactsQuery = query(
      collection(db, contactsPath),
      where('ownerId', '==', uid),
      limit(MAX_CONTACTS),
    );
    const unsubContacts = onSnapshot(
      contactsQuery,
      (snapshot) => {
        const items: Contact[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Contact, 'id'>),
        }));
        const savedEmis = items.map(contactToEmi);
        setEmis(savedEmis.filter((emi) => emi !== null));
        const savedCards = items.map(contactToCard);
        setCards(savedCards.filter((card) => card !== null));
        setNotes(contactsToNotes(items));
        const thingsToBuy = items.map(contactToToBuy);
        setToBuy(thingsToBuy.filter((item) => item !== null));
        allContacts.current = items;
        const repeats = items.map(contactToRepeating);
        setRepeating(repeats.filter((item) => item !== null));
        const quick = items.map(contactToQuickAdd);
        setQuickAdds(quick.filter((item) => item !== null));
        const limits = items.map(contactToLimit);
        setCategoryLimits(limits.filter((item) => item !== null));
        const phones = items.map(contactToPhone);
        setAlertPhones(phones.filter((phone) => phone !== null));
        setContacts(
          items.filter(
            (item, index) =>
              ![savedEmis, savedCards, phones, repeats, quick, limits, thingsToBuy].some((found) => found[index]) && !isNoteContact(item),
          ),
        );
        // Waits for the saved contacts, so importing can tell who is new
        if (wantsContactsPrompt()) setAskForContacts(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, contactsPath);
      },
    );

    return () => {
      active = false;
      unsubTx();
      unsubContacts();
    };
  }, [authReady, uid, user]);

  const alerts = usePhoneAlerts(uid, alertPhones, async () => (user ? user.getIdToken() : ''));

  // The same things as the number on the bell. api/_push.js uses these ids as notification tags.
  const today = todayIso();
  const owed = useMemo(() => owedItems(emis, cards, transactions), [emis, cards, transactions]);
  const plan = useMemo(() => monthPlan(transactions, owed, repeating, today.slice(0, 7)), [transactions, owed, repeating, today]);
  // Debts are reminders already
  const duePayments = owed.filter((item) => item.kind !== 'debt' && item.nextDate <= today);

  // Adds repeating entries whose day has come. Each round is tried once, until the count changes.
  const tried = useRef(new Set<string>());
  useEffect(() => {
    if (!uid || dataLoading) return;
    for (const item of repeating) {
      const dates = datesToAdd(item, today);
      const round = `${item.id} ${item.firstDate} ${item.done}`;
      if (dates.length === 0 || tried.current.has(round)) continue;
      tried.current.add(round);
      const savedIds = new Set(transactions.map((tx) => tx.id));
      addRepeated(uid, item, dates, savedIds, cards.map((card) => card.id))
        .then(() => showToast(`${item.name} ${formatINR(item.amount)} was added by itself.`))
        .catch((err) => console.error('Adding a repeating entry failed:', err));
    }
  }, [uid, dataLoading, repeating, transactions, cards, today, showToast]);

  const dueTags = [
    ...transactions.filter((t) => t.status === 'pending' && t.dueDate && t.dueDate <= today).map((t) => t.id),
    ...duePayments.map((item) => item.id),
    ...notes.filter((note) => note.remindOn && note.remindOn <= today).map((note) => note.id),
    ...toBuy.filter((item) => isReminderDue(item, plan.free, today)).map((item) => item.id),
  ];
  const dueCount = dueTags.length;
  const dueKey = dueTags.join(' ');
  const dueLoaded = !dataLoading && alertPhones !== null;

  useEffect(() => {
    if (!dueLoaded) return;
    closeDoneAlerts(dueKey ? dueKey.split(' ') : []).catch((err) => {
      console.error('Failed to update notifications:', err);
    });
  }, [dueLoaded, dueKey]);

  const openPage = useRef(setActiveTab);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data === 'open-reminders') openPage.current('pending');
      if (event.data === 'open-history') openPage.current('transactions');
    };
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage);
  }, []);

  const monthlyLimit = profile?.monthlyBudget || 0;
  const monthKey = currentMonthKey();
  const spentThisMonth = useMemo(() => spentInMonth(transactions, monthKey), [transactions, monthKey]);

  const categoryUses = useMemo(
    () => limitUses(categoryLimits, transactions, monthKey),
    [categoryLimits, transactions, monthKey],
  );

  // Covers every way money goes out: new entries, reminders marked done and EMIs
  useEffect(() => {
    if (dataLoading) return;
    const lines: string[] = [];
    const overAll = monthlyLimit > 0 && spentThisMonth > monthlyLimit && shouldWarnOnce(monthKey, `all ${monthlyLimit}`);
    if (overAll) lines.push(`You spent ${formatINR(spentThisMonth)} this month. Your limit is ${formatINR(monthlyLimit)}.`);
    const news = categoryUses.filter(
      (use) => use.state !== 'ok' && shouldWarnOnce(monthKey, `${use.category} ${use.limit} ${use.state}`),
    );
    for (const use of news) {
      lines.push(`${use.category}: ${formatINR(use.spent)} of your ${formatINR(use.limit)} limit.`);
    }
    if (lines.length === 0) return;
    const over = overAll || news.some((use) => use.state === 'over');
    setLimitNews({ over, title: over ? 'You crossed your limit' : 'You are close to your limit', lines });
  }, [dataLoading, monthKey, monthlyLimit, spentThisMonth, categoryUses]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message.replace(/^Firebase:\s*/i, '')
          : 'Sign-in could not be completed.',
      );
    }
  };

  const handleSignOut = async () => {
    // Money details must not reach this phone after signing out
    if (alerts.on) await alerts.turnOff();
    await signOut(auth);
    setAskForContacts(false);
    window.localStorage.removeItem(CONTACTS_ASKED_KEY);
  };

  const handleNavigate = (tab: NavTab) => {
    setStartAmount(0);
    setActiveTab(tab);
    window.scrollTo(0, 0);
  };

  const handleOpenPayApp = (app: PayApp) => {
    rememberPayment({ appName: app.name, date: todayIso() });
    setPayingWith(app.name);
    window.location.href = app.link;
  };

  const handleCreateTransaction = async (
    input: TransactionInput,
    repeat: { paidWith: string; cardId: string } | null = null,
  ) => {
    if (!uid) return;
    await createTransaction(uid, input);
    if (repeat) {
      await createContact(uid, repeatingToContact(repeatFrom(input, repeat.paidWith, repeat.cardId, todayIso())));
      showToast('Saved. Paisa adds it every month now.');
      return;
    }
    showToast(input.status === 'pending' ? 'Reminder saved.' : 'Entry saved.');
  };

  const handleSaveRepeating = async (id: string | null, input: RepeatingInput) => {
    if (!uid) return;
    if (id) await updateContact(uid, id, repeatingToContact(input));
    else await createContact(uid, repeatingToContact(input));
    showToast('Saved. Paisa adds it every month.');
  };

  const handleDeleteRepeating = async (item: Repeating) => {
    if (!uid) return;
    if (!window.confirm(`Stop adding ${item.name} every month? Entries already in History stay.`)) return;
    await deleteContact(uid, item.id);
    showToast('Stopped.');
  };

  const handleUseQuickAdd = async (item: QuickAdd) => {
    if (!uid) return;
    const id = await createTransaction(uid, toEntry(item, todayIso(), cards.map((card) => card.id)));
    showToast(`${item.name} ${formatINR(item.amount)} saved.`, () => {
      setToast(null);
      deleteTransaction(uid, id).catch((err) => {
        console.error('Undo failed:', err);
        showToast("Couldn't undo. Delete it in History.");
      });
    });
  };

  const handleSaveQuickAdd = async (id: string | null, input: QuickAddInput) => {
    if (!uid) return;
    if (id) await updateContact(uid, id, quickAddToContact(input));
    else await createContact(uid, quickAddToContact(input));
    showToast('Button saved.');
  };

  const handleDeleteQuickAdd = async (item: QuickAdd) => {
    if (!uid) return;
    await deleteContact(uid, item.id);
    showToast('Button deleted.');
  };

  const handleSaveCategoryLimit = async (category: string, limit: number) => {
    if (!uid) return;
    const saved = categoryLimits.find((item) => item.category === category);
    if (limit === 0) {
      if (saved) await deleteContact(uid, saved.id);
    } else if (saved) await updateContact(uid, saved.id, limitToContact({ category, limit }));
    else await createContact(uid, limitToContact({ category, limit }));
    showToast(limit > 0 ? 'Limit saved.' : 'Limit removed.');
  };

  const handleBackup = () => {
    const backup = makeBackup(todayIso(), profile, allContacts.current, transactions, photos);
    downloadFile(new Blob([JSON.stringify(backup)], { type: 'application/json' }), `Paisa-backup-${backup.savedOn}.json`);
    showToast('Backup saved. Look in your downloads.');
  };

  const handleRestore = async (text: string): Promise<string> => {
    if (!uid) return '';
    const backup = readBackup(text);
    const missing = missingItems(backup, allContacts.current, transactions, todayIso());
    const entries = missing.transactions.length;
    const others = missing.contacts.length;
    const newPhotos = Object.fromEntries(Object.entries(backup.photos).filter(([key]) => !photos[key]));
    const lostLimit = !monthlyLimit && backup.profile.monthlyBudget > 0;
    if (entries + others + Object.keys(newPhotos).length === 0 && !lostLimit) {
      return 'Nothing is missing. Everything in this backup is already in Paisa.';
    }
    const from = backup.savedOn ? ` from ${formatDisplayDate(backup.savedOn)}` : '';
    const question = `Put back ${entries} missing ${entries === 1 ? 'entry' : 'entries'} and ${others} other saved ${others === 1 ? 'thing' : 'things'}${from}? Things you deleted on purpose come back too.`;
    if (!window.confirm(question)) return '';
    await restoreItems(uid, missing);
    if (lostLimit && profile) await handleSaveLimit(backup.profile.monthlyBudget);
    try {
      savePhotos(newPhotos);
    } catch {
      // Photos are only extra, and this device may be full
    }
    return `Done. ${entries} ${entries === 1 ? 'entry' : 'entries'} and ${others} other ${others === 1 ? 'thing' : 'things'} are back.`;
  };

  const handleUpdateTransaction = async (
    id: string,
    input: Omit<TransactionInput, 'status'>,
    currentStatus: TransactionStatus,
  ) => {
    if (!uid) return;
    await updateTransaction(uid, id, input, currentStatus);
    showToast('Transaction updated.');
  };

  const handleConfirmSettle = async (
    id: string,
    options: { addedAmount: number; upiRef: string; paymentMethod: PaymentMethod; date: string; notes: string },
  ) => {
    if (!uid) return;
    await settlePendingTransaction(uid, id, options);
    showToast('Marked as settled.');
  };

  const handleDeleteTransaction = async (tx: Transaction) => {
    if (!uid) return;
    if (!window.confirm(`Delete "${tx.title}"? This can't be undone.`)) return;
    await deleteTransaction(uid, tx.id);
    showToast('Entry removed.');
  };

  const handleCreateContact = async (input: ContactInput) => {
    if (!uid) return;
    await createContact(uid, input);
    showToast('Payee saved.');
  };

  const handleUpdateContact = async (id: string, input: ContactInput) => {
    if (!uid) return;
    await updateContact(uid, id, input);
    showToast('Payee updated.');
  };

  const handleDeleteContact = async (id: string) => {
    if (!uid) return;
    if (!window.confirm("Delete this contact? This can't be undone.")) return;
    await deleteContact(uid, id);
    const removed = contacts.find((c) => c.id === id);
    if (removed) savePhotos({ [personKey(removed.name)]: '' });
    showToast('Payee deleted.');
  };

  /** Saves new people, adds photos to the ones already here, and returns what happened. */
  const handleImportPeople = async (people: ImportedPerson[]): Promise<string> => {
    if (!uid) return '';
    const { newItems, newPhotos } = await mergeImported(people, contacts);
    const photoCount = Object.keys(newPhotos).length;
    if (newItems.length === 0 && photoCount === 0) {
      return 'Nothing new to add. These people are already in Paisa.';
    }
    const added = await importContactsBatch(uid, newItems);
    let photoText = `${photoCount} ${photoCount === 1 ? 'photo' : 'photos'} found.`;
    try {
      savePhotos(newPhotos);
    } catch {
      photoText = "This device is out of space, so the photos weren't saved.";
    }
    return `${added} new ${added === 1 ? 'person' : 'people'} added. ${photoText}`;
  };

  const closeContactsPrompt = () => {
    setAskForContacts(false);
    try {
      window.localStorage.setItem(CONTACTS_ASKED_KEY, '1');
    } catch {
      // Storage unavailable: asks again next time
    }
  };

  const handleSaveEmi = async (id: string | null, input: EmiInput) => {
    if (!uid) return;
    if (id) await updateContact(uid, id, emiToContact(input));
    else await createContact(uid, emiToContact(input));
    showToast(input.kind === 'loan' ? 'Loan saved.' : 'EMI saved.');
  };

  const handlePayEmi = async (emi: Emi) => {
    if (!uid) return;
    const question = `Mark payment ${emi.paid + 1} of ${emi.count} to ${emi.name} as paid? ${formatINR(emi.amount)} is added to Money out.`;
    if (!window.confirm(question)) return;
    await payEmi(uid, emi, todayIso());
    showToast('Marked as paid.');
  };

  const handleDeleteEmi = async (emi: Emi) => {
    if (!uid) return;
    if (!window.confirm(`Delete the ${emi.kind === 'loan' ? 'loan' : 'EMI'} for ${emi.name}? Payments already in History stay.`)) return;
    await deleteContact(uid, emi.id);
    showToast('Deleted.');
  };

  const handleSaveCard = async (id: string | null, input: CardInput) => {
    if (!uid) return;
    if (id) await updateContact(uid, id, cardToContact(input));
    else await createContact(uid, cardToContact(input));
    showToast('Card saved.');
  };

  const handlePayCard = async (card: CreditCard, amount: number, billDone: boolean) => {
    if (!uid) return;
    const { notCounted } = cardTotals(card, transactions);
    await payCard(
      uid,
      afterCardPayment(card, transactions, amount, billDone, today),
      Math.min(amount, notCounted),
      today,
    );
    showToast('Payment saved.');
  };

  const handleDeleteCard = async (card: CreditCard) => {
    if (!uid) return;
    if (!window.confirm(`Delete the ${card.bank} card? What you spent with it stays in History.`)) return;
    await deleteContact(uid, card.id);
    showToast('Card deleted.');
  };

  const handleSaveNote = async (note: Note | null, input: NoteInput) => {
    if (!uid) return;
    await saveNote(uid, note, input);
    showToast(input.remindOn ? 'Note and reminder saved.' : 'Note saved.');
  };

  const handleNoteDone = async (note: Note) => {
    if (!uid) return;
    await saveNote(uid, note, { ...note, remindOn: '' });
    showToast('Done. The note stays in Notepad.');
  };

  const handleDeleteNote = async (note: Note) => {
    if (!uid) return;
    if (!window.confirm(`Delete "${note.title}"? This can't be undone.`)) return;
    await deleteNote(uid, note);
    showToast('Note deleted.');
  };

  const handleSaveToBuy = async (item: ToBuy | null, input: ToBuyInput) => {
    if (!uid) return;
    const contact = toBuyToContact({ boughtOn: '', entryId: '', ...item, ...input });
    if (item) await updateContact(uid, item.id, contact);
    else await createContact(uid, contact);
    showToast(item ? 'Saved.' : 'Added to the list.');
  };

  const handleToBuyReminded = async (item: ToBuy) => {
    if (!uid) return;
    await updateContact(uid, item.id, toBuyToContact({ ...item, remind: '' }));
    showToast('Done. It stays on the To buy list.');
  };

  const handleDeleteToBuy = async (item: ToBuy) => {
    if (!uid) return;
    const kept = item.entryId ? ' Its expense stays in History.' : '';
    if (!window.confirm(`Delete "${item.name}" from the list?${kept}`)) return;
    await deleteContact(uid, item.id);
    showToast('Deleted from the list.');
  };

  const handleBuy = async (item: ToBuy, purchase: Purchase) => {
    if (!uid) return;
    const entryId = await buyItem(uid, item, purchase, cards.map((card) => card.id));
    showToast(entryId ? `${item.name} bought. ${formatINR(purchase.price)} added to expenses.` : `${item.name} bought.`, () => {
      setToast(null);
      putBackItem(uid, item, entryId).catch((err) => {
        console.error('Undo failed:', err);
        showToast("Couldn't undo. Please try again from the Bought list.");
      });
    });
  };

  const handlePutBack = async (item: ToBuy) => {
    if (!uid) return;
    // The expense may be deleted from History by now
    const entry = transactions.find((t) => t.id === item.entryId);
    if (entry && !window.confirm(`Put "${item.name}" back? Its ${formatINR(entry.amount)} expense is deleted from History too.`)) return;
    try {
      await putBackItem(uid, item, entry?.id ?? '');
      showToast('Back on the list.');
    } catch (err) {
      console.error('Putting it back failed:', err);
      showToast("Couldn't put it back. Please try again.");
    }
  };

  const handleExportPdf = async (entries: Transaction[], filter: string) => {
    if (!user) return;
    try {
      await downloadStatement(entries, filter, profile?.displayName || user.displayName || '', () => user.getIdToken());
      showToast('PDF saved. Look in your downloads.');
    } catch (err) {
      console.error('Making the PDF failed:', err);
      showToast("Couldn't make the PDF. Check your internet and try again.");
    }
  };

  const handleCalculatorAdd = (target: MoneyTarget, amount: number) => {
    if (target === 'emi' || target === 'debts') {
      handleNavigate(target);
      setStartAmount(amount);
    } else {
      setModalState({ open: true, mode: 'create', initial: { direction: target, amount } });
    }
  };

  const handleAddDebt = async ({ direction, name, amount, paid, dueDate, note, movedNow }: DebtInput) => {
    if (!uid) return;
    const entry = {
      title: name,
      payeeName: name,
      payeeUpiId: '',
      contactId: '',
      amount,
      category: DEBT_CATEGORY,
      paymentMethod: 'upi' as const,
      upiRef: '',
      date: todayIso(),
      notes: note,
    };
    // What was paid before is only written down, because that money didn't move today
    const paidNote = paid > 0 ? `Paid ${formatINR(paid)} of ${formatINR(amount)} by ${formatDisplayDate(todayIso())}` : '';
    await createTransaction(uid, {
      ...entry,
      amount: amount - paid,
      notes: [paidNote, note].filter(Boolean).join('. '),
      direction,
      status: 'pending',
      dueDate,
    });
    if (movedNow) {
      await createTransaction(uid, {
        ...entry,
        direction: direction === 'sent' ? 'received' : 'sent',
        status: 'completed',
        dueDate: '',
      });
    }
    showToast('Debt saved.');
  };

  const handlePayDebt = async (debt: Transaction, amount: number) => {
    if (!uid) return;
    if (amount < debt.amount) await payPartOfDebt(uid, debt, amount);
    else {
      await settlePendingTransaction(uid, debt.id, {
        addedAmount: debt.amount === 0 ? amount : 0,
        notes: debt.notes,
      });
    }
    showToast('Payment saved.');
  };

  const handleSaveLimit = async (limit: number) => {
    if (!uid || !profile) throw new Error('The profile has not loaded yet');
    await updateUserBudget(uid, profile.displayName, limit, profile.defaultUpiId, profile.occupation);
    setProfile({ ...profile, monthlyBudget: limit });
    showToast(limit > 0 ? 'Limit saved.' : 'Limit turned off.');
  };

  const handleSaveProfile = async (details: {
    displayName: string;
    occupation: string;
    defaultUpiId: string;
  }) => {
    if (!uid || !user) return;
    await updateUserBudget(
      uid,
      details.displayName,
      monthlyLimit,
      details.defaultUpiId,
      details.occupation,
    );
    setProfile((prev) =>
      prev
        ? { ...prev, ...details }
        : {
            ownerId: uid,
            email: user.email || '',
            monthlyBudget: 0,
            ...details,
          },
    );
    showToast('Account profile updated.');
  };

  const handleSeedSampleData = async () => {
    if (!uid) return;
    await seedSampleDataForUser(uid);
    showToast('Sample records added.');
  };

  const deleteChats = () => {
    if (!uid) return;
    writeChats(uid, []);
    setChatRequest(null);
    setChatRound((round) => round + 1);
  };

  const handleDeleteChats = () => {
    if (!window.confirm("Delete all your chats? This can't be undone. What you saved from them stays in Paisa.")) return;
    deleteChats();
    showToast('All chats deleted.');
  };

  const handleClearUserData = async (includeContacts: boolean) => {
    if (!uid) return;
    await clearAllUserData(uid, { includeContacts });
    if (includeContacts) {
      clearPhotos();
      deleteChats();
    }
    showToast(
      includeContacts
        ? 'Database emptied. Everything is now ₹0.'
        : 'All transactions cleared. Balances are now ₹0.',
    );
  };

  // The opening logo in index.html covers the screen until then
  if (!authReady) return null;

  if (!user) {
    return (
      <Suspense fallback={null}>
        <SignInView onSignIn={handleSignIn} error={authError} />
      </Suspense>
    );
  }

  const lockScreen = lock.locked && <LockScreen pinLength={lock.pinLength} onUnlock={lock.unlock} onSignOut={handleSignOut} />;
  if (!opened) return lockScreen;

  return (
    <ContactPhotosContext.Provider value={photos}>
    {lockScreen}
    <div className="min-h-screen bg-[#ffffff] flex" inert={lock.locked}>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-[248px] shrink-0 bg-white border-r border-neutral-200 sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-neutral-200">
          <PaisaLogo size="md" />
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item, index) => {
            const active = activeTab === item.id;
            return (
              <Fragment key={item.id}>
              {item.id === 'limit' && (
                <p className="px-3 pt-4 pb-1 text-xs font-medium text-neutral-500">More</p>
              )}
              <button
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-brand text-on-brand'
                    : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-50'
                }`}
              >
                <span className="inline-flex items-center gap-3">
                  <LiveIcon icon={item.icon} move={item.id} order={index} className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {item.id === 'pending' && dueCount > 0 && (
                  <span className="font-mono text-xs tabular-nums">
                    {dueCount}
                  </span>
                )}
              </button>
              </Fragment>
            );
          })}
        </nav>

        <div className="p-4 border-t border-neutral-200">
          <div className="flex items-center gap-3 mb-3">
            <UserAvatar photo={user.photoURL} name={user.displayName || user.email || ''} className="w-10 h-10 text-sm" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-neutral-900 truncate">
                {user.displayName || 'Account'}
              </p>
              <p className="text-[11px] text-neutral-500 truncate">{user.email}</p>
            </div>
          </div>
          <div className="space-y-2">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-[calc(3.5rem+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] lg:h-16 bg-white border-b border-neutral-200 px-4 sm:px-8 flex items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
              aria-haspopup="dialog"
              className="lg:hidden flex items-center justify-center shrink-0"
            >
              <PaisaLogo size="md" showWordmark={activeTab === 'overview'} />
            </button>
            {activeTab !== 'overview' && (
              <h1 className="lg:hidden font-display text-base font-semibold text-neutral-900 truncate">
                {TAB_TITLES[activeTab]}
              </h1>
            )}
            <h1 className="hidden lg:block font-display text-xl font-semibold text-neutral-900 truncate whitespace-nowrap">
              {TAB_TITLES[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleNavigate('pending')}
            aria-label={dueCount > 0 ? `Reminders, ${dueCount} due` : 'Reminders'}
            className={`relative w-10 h-10 flex items-center justify-center rounded-xl transition-colors ${
              activeTab === 'pending' ? 'text-on-brand bg-brand' : 'text-neutral-600 bg-neutral-100'
            }`}
          >
            <Bell className="w-5 h-5" />
            {dueCount > 0 && (
              <span
                className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full text-[11px] font-bold flex items-center justify-center"
                style={{ background: '#dc2626', color: '#ffffff' }}
              >
                {dueCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setModalState({ open: true, mode: 'create' })}
            className="hidden lg:inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-on-brand bg-brand hover:bg-brand-hover rounded-xl transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            <Plus className="w-4 h-4" />
            Add Entry
          </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-8 pt-4 sm:pt-7 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-8">
          <Suspense fallback={null}>
          {activeTab === 'overview' && (
            <OverviewView
              transactions={transactions}
              payingWith={payingWith}
              onOpenPayApp={handleOpenPayApp}
              onEnterDetails={() => openPaidForm(takeStartedPayment())}
              monthlyLimit={monthlyLimit}
              spentThisMonth={spentThisMonth}
              emis={emis}
              cards={cards}
              owed={owed}
              onPlan={() => setPlanning(true)}
              quickAdd={{
                items: quickAdds,
                cards,
                lastPaidWith: lastPaidWith(transactions),
                onUse: handleUseQuickAdd,
                onSave: handleSaveQuickAdd,
                onDelete: handleDeleteQuickAdd,
              }}
              categoryLimits={categoryUses}
              hiddenBoxes={settings.hiddenBoxes}
              onToggleBox={(box) =>
                updateSettings({
                  hiddenBoxes: settings.hiddenBoxes.includes(box)
                    ? settings.hiddenBoxes.filter((b) => b !== box)
                    : [...settings.hiddenBoxes, box],
                })
              }
              loading={dataLoading}
              onNavigate={handleNavigate}
              onOpenNewTransaction={(defaults) =>
                setModalState({ open: true, mode: 'create', initial: defaults })
              }
              onSeedSampleData={handleSeedSampleData}
            />
          )}

          {activeTab === 'transactions' && (
            <TransactionsView
              onExportPdf={handleExportPdf}
              transactions={transactions}
              onEdit={(tx) => setModalState({ open: true, mode: 'edit', initial: tx })}
              onSettle={(tx) => setModalState({ open: true, mode: 'settle', initial: tx })}
              onDelete={handleDeleteTransaction}
            />
          )}

          {activeTab === 'search' && (
            <SearchView
              transactions={transactions}
              contacts={contacts}
              owed={owed}
              pages={NAV_ITEMS.filter((item) => item.id !== 'search')}
              onNavigate={handleNavigate}
              onEdit={(tx) => setModalState({ open: true, mode: 'edit', initial: tx })}
              onSettle={(tx) => setModalState({ open: true, mode: 'settle', initial: tx })}
              onDelete={handleDeleteTransaction}
            />
          )}

          {activeTab === 'pending' && (
            <RemindersView
              transactions={transactions}
              duePayments={duePayments}
              onOpenPayment={(item) => handleNavigate(item.tab)}
              notes={notes}
              onOpenNotes={() => {
                setNotepadTab('notes');
                handleNavigate('notes');
              }}
              toBuy={toBuy}
              free={plan.free}
              onOpenToBuy={() => {
                setNotepadTab('buy');
                handleNavigate('notes');
              }}
              onToBuyDone={handleToBuyReminded}
              onNoteDone={handleNoteDone}
              onOpenNew={(defaults) =>
                setModalState({ open: true, mode: 'create', initial: defaults })
              }
              onEdit={(tx) => setModalState({ open: true, mode: 'edit', initial: tx })}
              onSettle={(tx) => setModalState({ open: true, mode: 'settle', initial: tx })}
              onDelete={handleDeleteTransaction}
            />
          )}

          {activeTab === 'notes' && (
            <NotesView
              notes={notes}
              onSave={handleSaveNote}
              onDelete={handleDeleteNote}
              onReminded={handleNoteDone}
              tab={notepadTab}
              onTab={setNotepadTab}
              toBuy={{
                items: toBuy,
                money: plan,
                cards,
                lastPaidWith: lastPaidWith(transactions),
                onSave: handleSaveToBuy,
                onDelete: handleDeleteToBuy,
                onBuy: handleBuy,
                onPutBack: handlePutBack,
              }}
            />
          )}

          {activeTab === 'contacts' && (
            <ContactsView
              contacts={contacts}
              transactions={transactions}
              onCreateContact={handleCreateContact}
              onUpdateContact={handleUpdateContact}
              onDeleteContact={handleDeleteContact}
              onImportPeople={handleImportPeople}
              onSavePhotos={savePhotos}
              onOpenNew={(defaults) =>
                setModalState({ open: true, mode: 'create', initial: defaults })
              }
            />
          )}

          {activeTab === 'account' && (
            <>
            <AccountView
              user={user}
              profile={profile}
              transactions={transactions}
              contactCount={contacts.length}
              onSaveProfile={handleSaveProfile}
              onClearData={handleClearUserData}
              onExportPdf={handleExportPdf}
            />
            <div className="lg:hidden mt-6 space-y-3 print:hidden">
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full min-h-12 inline-flex items-center justify-center gap-2 text-sm font-medium text-red-700 bg-white border border-neutral-200 rounded-xl"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
            </>
          )}

          {activeTab === 'limit' && (
            <LimitView
              limit={monthlyLimit}
              spent={spentThisMonth}
              onSave={handleSaveLimit}
              categories={categoryUses}
              onSaveCategory={handleSaveCategoryLimit}
            />
          )}

          {activeTab === 'repeat' && (
            <RepeatingView
              items={repeating}
              cards={cards}
              lastPaidWith={lastPaidWith(transactions)}
              onSave={handleSaveRepeating}
              onDelete={handleDeleteRepeating}
            />
          )}

          {activeTab === 'emi' && (
            <EmiView
              emis={emis}
              startAmount={startAmount}
              onSave={handleSaveEmi}
              onMarkPaid={handlePayEmi}
              onDelete={handleDeleteEmi}
            />
          )}

          {activeTab === 'cards' && (
            <CardsView
              cards={cards}
              transactions={transactions}
              onSave={handleSaveCard}
              onPay={handlePayCard}
              onDelete={handleDeleteCard}
              onUse={(card) =>
                setModalState({
                  open: true,
                  mode: 'create',
                  initial: { direction: 'sent', paymentMethod: 'card', contactId: card.id },
                })
              }
            />
          )}

          {activeTab === 'debts' && (
            <DebtsView
              transactions={transactions}
              contacts={contacts}
              startAmount={startAmount}
              onAdd={handleAddDebt}
              onAsk={(question) => setChatRequest({ question })}
              onPay={handlePayDebt}
              onEdit={(tx) => setModalState({ open: true, mode: 'edit', initial: tx })}
              onDelete={handleDeleteTransaction}
            />
          )}

          {activeTab === 'calculator' && <CalculatorView onAdd={handleCalculatorAdd} />}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              onChange={updateSettings}
              alerts={alerts}
              lock={lock}
              onDeleteChats={handleDeleteChats}
              emailKey={user.refreshToken}
              onOpenAccount={() => handleNavigate('account')}
              onSignOut={handleSignOut}
              onBackup={handleBackup}
              onRestore={handleRestore}
            />
          )}
          </Suspense>
        </main>
      </div>

      {menuOpen && (
        <SideMenu
          name={profile?.displayName || user.displayName || 'Account'}
          email={user.email || ''}
          photo={user.photoURL}
          activeTab={activeTab}
          dueCount={dueCount}
          onNavigate={handleNavigate}
          onAdd={() => setModalState({ open: true, mode: 'create' })}
          onSignOut={handleSignOut}
          onClose={closeMenu}
        />
      )}

      {/* Add / Edit / Settle Modal */}
      <TransactionModal
        open={modalState.open}
        mode={modalState.mode}
        initial={modalState.initial}
        contacts={contacts}
        cards={cards}
        transactions={transactions}
        onClose={() => setModalState({ open: false, mode: 'create' })}
        onSaveCreate={handleCreateTransaction}
        onSaveEdit={handleUpdateTransaction}
        onConfirmSettle={handleConfirmSettle}
      />

      {limitNews && settings.welcomed && !modalState.open && (
        <LimitWarning
          news={limitNews}
          onOpenLimit={() => {
            setLimitNews(null);
            handleNavigate('limit');
          }}
          onClose={() => setLimitNews(null)}
        />
      )}

      {askForContacts && settings.welcomed && !limitNews && !modalState.open && (
        <ImportContactsPrompt
          onImport={async (people) => {
            const message = await handleImportPeople(people);
            closeContactsPrompt();
            showToast(message);
          }}
          onImportAll={() => {
            closeContactsPrompt();
            handleNavigate('contacts');
          }}
          onClose={closeContactsPrompt}
        />
      )}

      {planning && (
        <PlanSheet
          plan={plan}
          onAsk={(question) => setChatRequest({ question })}
          onClose={() => setPlanning(false)}
        />
      )}

      <AiChat
        key={`${user.uid} ${chatRound}`}
        uid={user.uid}
        getData={() => buildAiData({ transactions, emis, cards, notes, repeating, categoryLimits, limit: monthlyLimit })}
        request={chatRequest}
        asPage={activeTab === 'chat'}
        onHome={activeTab === 'overview'}
        chatButton={settings.chatButton}
        onChatButton={(chatButton) => updateSettings({ chatButton })}
        getIdToken={() => user.getIdToken()}
        voiceLang={settings.voiceLang}
        onOpenPage={handleNavigate}
        // The chat says so itself, and the message would cover the typing box
        onSaved={() => setToast(null)}
        checkAction={(action) =>
          checkAction(
            action,
            { emis, cards, transactions },
            {
              saveEmi: (input) => handleSaveEmi(null, input),
              saveCard: (input) => handleSaveCard(null, input),
              saveEntry: handleCreateTransaction,
              saveNote: (input) => handleSaveNote(null, input),
              saveDebt: handleAddDebt,
              savePerson: handleCreateContact,
              saveLimit: handleSaveLimit,
              payEmi: (emi) => payEmi(user.uid, emi, todayIso()),
              finish: (reminder, addedAmount) =>
                settlePendingTransaction(user.uid, reminder.id, {
                  addedAmount,
                  paymentMethod: reminder.paymentMethod,
                  notes: reminder.notes,
                }),
            },
          )
        }
      />

      {!settings.welcomed && (
        <WelcomeCard
          name={(profile?.displayName || user.displayName || '').split(' ')[0]}
          chatButton={settings.chatButton}
          onChatButton={(chatButton) => updateSettings({ chatButton })}
          onContinue={() => updateSettings({ welcomed: true })}
        />
      )}

      {/* Offline indicator */}
      <OfflineIndicator />

      {/* Mobile Bottom Navigation Bar with Add in the center */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-neutral-200 px-2 pb-[env(safe-area-inset-bottom)] print:hidden"
      >
        <div className="grid grid-cols-5 items-center h-16">
          <NavButton tab="overview" label="Home" icon={Home} activeTab={activeTab} onOpen={handleNavigate} />
          <NavButton tab="search" label="Search" icon={Search} activeTab={activeTab} onOpen={handleNavigate} />

          <button
            type="button"
            onClick={() => setModalState({ open: true, mode: 'create' })}
            aria-label="Add entry"
            className="flex flex-col items-center justify-center -mt-5"
          >
            <span
              className="w-14 h-14 rounded-full border-4 border-[#ffffff] flex items-center justify-center shadow-sm active:scale-95 transition-transform"
              style={{ background: 'var(--color-brand)', color: 'var(--color-on-brand)' }}
            >
              <Plus className="w-6 h-6" />
            </span>
            <span className="mt-1 text-[10px] font-semibold text-neutral-700 leading-none whitespace-nowrap">
              Add
            </span>
          </button>

          <NavButton tab="transactions" label="History" icon={ArrowLeftRight} activeTab={activeTab} onOpen={handleNavigate} />
          <NavButton tab="account" label="Account" icon={UserCircle} activeTab={activeTab} onOpen={handleNavigate} />
        </div>
      </nav>

      {/* Quiet Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] left-4 right-4 text-center lg:left-auto lg:bottom-5 lg:right-5 z-50 px-4 py-2.5 text-xs font-medium text-white bg-neutral-900 rounded-lg border border-neutral-700"
        >
          {toast.message}
          {toast.undo && (
            <button type="button" onClick={toast.undo} className="ml-3 px-2 text-xs font-bold underline">
              Undo
            </button>
          )}
        </div>
      )}
    </div>
    </ContactPhotosContext.Provider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PaisaApp />
    </ErrorBoundary>
  );
}
