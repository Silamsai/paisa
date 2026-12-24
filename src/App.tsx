import { useCallback, useEffect, useState } from 'react';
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
  Clock,
  Home,
  LogOut,
  Plus,
  QrCode,
  ScanLine,
  Settings,
  UserCircle,
  Users,
} from 'lucide-react';
import { AccountView } from './components/AccountView';
import { ContactsView } from './components/ContactsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OverviewView } from './components/OverviewView';
import { PaisaLogo } from './components/PaisaLogo';
import { PendingDuesView } from './components/PendingDuesView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsView } from './components/SettingsView';
import { SideMenu } from './components/SideMenu';
import { SignInView } from './components/SignInView';
import { TransactionModal } from './components/TransactionModal';
import { TransactionsView } from './components/TransactionsView';
import { UpiPayView } from './components/UpiPayView';
import { UpiReturnModal, type ActiveUpiAttempt } from './components/UpiReturnModal';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import {
  clearAllUserData,
  createContact,
  createTransaction,
  deleteContact,
  deleteTransaction,
  ensureUserProfile,
  importContactsBatch,
  seedSampleDataForUser,
  settlePendingTransaction,
  updateContact,
  updateTransaction,
  updateUserBudget,
  type ContactInput,
  type TransactionInput,
} from './lib/firestoreService';
import { useSettings } from './lib/settings';
import { todayIso } from './lib/upi';
import type {
  Contact,
  NavTab,
  PaymentMethod,
  Transaction,
  TransactionStatus,
  UpiDraft,
  UserProfile,
} from './types/finance';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Home }> = [
  { id: 'overview', label: 'Home', icon: Home },
  { id: 'transactions', label: 'History', icon: ArrowLeftRight },
  { id: 'pending', label: 'Pending Dues', icon: Clock },
  { id: 'upi', label: 'Scan & Pay', icon: QrCode },
  { id: 'contacts', label: 'Contacts', icon: Users },
  { id: 'account', label: 'Account', icon: UserCircle },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const TAB_TITLES: Record<NavTab, string> = {
  overview: 'Home',
  transactions: 'History',
  pending: 'Pending Dues',
  upi: 'Scan & Pay',
  contacts: 'Contacts',
  account: 'Account & Reports',
  settings: 'Settings',
};

const ACTIVE_UPI_KEY = 'paisa_active_upi_attempt';

function readStoredUpiAttempt(): ActiveUpiAttempt | null {
  try {
    const raw = window.localStorage.getItem(ACTIVE_UPI_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveUpiAttempt;
    if (!parsed || !parsed.transactionId || !parsed.payeeName) return null;
    return parsed;
  } catch {
    return null;
  }
}

function PaisaApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const { settings, updateSettings } = useSettings();
  const [upiDraft, setUpiDraft] = useState<UpiDraft | null>(null);
  const [returnAttempt, setReturnAttempt] = useState<ActiveUpiAttempt | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [modalState, setModalState] = useState<{
    open: boolean;
    mode: 'create' | 'edit' | 'settle';
    initial?: Partial<Transaction>;
  }>({ open: false, mode: 'create' });

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3000);
  }, []);

  useEffect(() => {
    void testConnection();
  }, []);

  // Each screen starts at the top instead of keeping the last scroll position
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab]);

  // Automatically check if the user returned from a UPI app (GPay / PhonePe / Paytm)
  useEffect(() => {
    if (!authReady || !user) return;

    const checkPendingReturn = () => {
      const stored = readStoredUpiAttempt();
      if (!stored) return;
      // Avoid firing immediately on the exact millisecond the user taps Pay
      if (Date.now() - stored.launchedAt < 800) return;
      setReturnAttempt(stored);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkPendingReturn();
      }
    };

    checkPendingReturn();
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', checkPendingReturn);
    window.addEventListener('pageshow', checkPendingReturn);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', checkPendingReturn);
      window.removeEventListener('pageshow', checkPendingReturn);
    };
  }, [authReady, user]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        // Don't show this user's unfinished payment to the next person on this device
        try {
          window.localStorage.removeItem(ACTIVE_UPI_KEY);
        } catch {
          // Ignore storage errors
        }
        setReturnAttempt(null);
        setUpiDraft(null);
        setMenuOpen(false);
        setProfile(null);
        setTransactions([]);
        setContacts([]);
        setDataLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid ?? null;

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
      limit(250),
    );
    const unsubTx = onSnapshot(
      txQuery,
      (snapshot) => {
        const items: Transaction[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Transaction, 'id'>),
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
      limit(100),
    );
    const unsubContacts = onSnapshot(
      contactsQuery,
      (snapshot) => {
        const items: Contact[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Contact, 'id'>),
        }));
        setContacts(items);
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
    await signOut(auth);
  };

  const handleNavigate = (tab: NavTab) => {
    setActiveTab(tab);
  };

  const handleStartUpiPay = (draft: Partial<UpiDraft>) => {
    setUpiDraft({
      payeeName: draft.payeeName || '',
      payeeUpiId: draft.payeeUpiId || '',
      amount: draft.amount || '',
      note: draft.note || '',
      category: draft.category || 'Family & Friends',
      contactId: draft.contactId || '',
      pendingTransactionId: draft.pendingTransactionId,
      mode: draft.mode || 'pay',
    });
    setActiveTab('upi');
  };

  const handleClearUpiDraft = useCallback(() => {
    setUpiDraft(null);
  }, []);

  const handleCreateTransaction = async (input: TransactionInput) => {
    if (!uid) return;
    await createTransaction(uid, input);
    showToast(input.status === 'pending' ? 'Saved to Pending Dues.' : 'Transaction logged.');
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
    options: { upiRef: string; paymentMethod: PaymentMethod; date: string; notes: string },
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
    showToast('Payee deleted.');
  };

  const handleImportContacts = async (items: ContactInput[]): Promise<number> => {
    if (!uid) return 0;
    const count = await importContactsBatch(uid, items);
    if (count > 0) {
      showToast(`Imported ${count} ${count === 1 ? 'contact' : 'contacts'}.`);
    }
    return count;
  };

  const handleRecordUpiCompleted = async (payload: {
    title: string;
    payeeName: string;
    payeeUpiId: string;
    contactId: string;
    amount: number;
    category: string;
    upiRef: string;
    saveContact: boolean;
    pendingTransactionId?: string;
  }) => {
    if (!uid) return;
    let resolvedContactId = payload.contactId;
    if (payload.saveContact && !resolvedContactId && payload.payeeUpiId) {
      resolvedContactId = await createContact(uid, {
        name: payload.payeeName,
        upiId: payload.payeeUpiId,
        type: 'person',
        category: payload.category,
        notes: 'Saved from UPI payment',
      });
    }

    if (payload.pendingTransactionId) {
      await settlePendingTransaction(uid, payload.pendingTransactionId, {
        upiRef: payload.upiRef,
        paymentMethod: 'upi',
        date: todayIso(),
        notes: `Paid via UPI (${payload.payeeUpiId || payload.payeeName})`,
      });
      showToast('Pending due settled.');
    } else {
      await createTransaction(uid, {
        title: payload.title,
        payeeName: payload.payeeName,
        payeeUpiId: payload.payeeUpiId,
        contactId: resolvedContactId,
        direction: 'sent',
        status: 'completed',
        amount: payload.amount,
        category: payload.category,
        paymentMethod: 'upi',
        upiRef: payload.upiRef,
        date: todayIso(),
        dueDate: '',
        notes: 'Initiated via Paisa UPI',
      });
      showToast('UPI payment recorded.');
    }
  };

  const handleSaveUpiPending = async (payload: {
    title: string;
    payeeName: string;
    payeeUpiId: string;
    contactId: string;
    amount: number;
    category: string;
    saveContact: boolean;
  }): Promise<string | null> => {
    if (!uid) return null;
    let resolvedContactId = payload.contactId;
    if (payload.saveContact && !resolvedContactId && payload.payeeUpiId) {
      resolvedContactId = await createContact(uid, {
        name: payload.payeeName,
        upiId: payload.payeeUpiId,
        type: 'person',
        category: payload.category,
        notes: 'Saved from UPI payment',
      });
    }
    const txId = await createTransaction(uid, {
      title: payload.title,
      payeeName: payload.payeeName,
      payeeUpiId: payload.payeeUpiId,
      contactId: resolvedContactId,
      direction: 'sent',
      status: 'pending',
      amount: payload.amount,
      category: payload.category,
      paymentMethod: 'upi',
      upiRef: '',
      date: todayIso(),
      dueDate: '',
      notes: 'Saved from Pay via UPI',
    });
    showToast('Saved to Pending Dues.');
    return txId;
  };

  const handleInitiateUpiLaunch = async (payload: {
    title: string;
    payeeName: string;
    payeeUpiId: string;
    contactId: string;
    amount: number;
    category: string;
    refId: string;
    note: string;
    saveContact: boolean;
    pendingTransactionId?: string;
    appName: string;
    deepLink: string;
    skipDeepLink?: boolean;
  }): Promise<string | null> => {
    if (!uid) return null;
    let txId = payload.pendingTransactionId || '';
    const wasAlreadyPending = Boolean(txId);

    if (!txId) {
      let resolvedContactId = payload.contactId;
      if (payload.saveContact && !resolvedContactId && payload.payeeUpiId) {
        resolvedContactId = await createContact(uid, {
          name: payload.payeeName,
          upiId: payload.payeeUpiId,
          type: 'person',
          category: payload.category,
          notes: 'Saved from UPI payment',
        });
      }
      txId = await createTransaction(uid, {
        title: payload.title,
        payeeName: payload.payeeName,
        payeeUpiId: payload.payeeUpiId,
        contactId: resolvedContactId,
        direction: 'sent',
        status: 'pending',
        amount: payload.amount,
        category: payload.category,
        paymentMethod: 'upi',
        upiRef: payload.refId,
        date: todayIso(),
        dueDate: todayIso(),
        notes: payload.skipDeepLink
          ? `Prepared for ${payload.appName} via Paisa`
          : `Opened ${payload.appName} via Paisa`,
      });
    }

    const attempt: ActiveUpiAttempt = {
      transactionId: txId,
      payeeName: payload.payeeName,
      payeeUpiId: payload.payeeUpiId,
      amount: payload.amount,
      refId: payload.refId,
      appName: payload.appName,
      launchedAt: Date.now(),
      wasAlreadyPending,
      category: payload.category,
      note: payload.note,
      deepLink: payload.deepLink,
    };

    try {
      window.localStorage.setItem(ACTIVE_UPI_KEY, JSON.stringify(attempt));
    } catch {
      // Ignore storage quota issues
    }

    if (payload.skipDeepLink) {
      return txId;
    }

    // Open the phone's UPI app chooser / selected app via deep link
    window.location.href = payload.deepLink;
    return txId;
  };

  const clearReturnAttempt = () => {
    try {
      window.localStorage.removeItem(ACTIVE_UPI_KEY);
    } catch {
      // Ignore storage errors
    }
    setReturnAttempt(null);
  };

  const handleConfirmReturnedPayment = async (attempt: ActiveUpiAttempt, utr: string) => {
    if (!uid) return;
    await settlePendingTransaction(uid, attempt.transactionId, {
      upiRef: utr,
      paymentMethod: 'upi',
      date: todayIso(),
      notes: `Confirmed paid via ${attempt.appName}`,
    });
    clearReturnAttempt();
    showToast('Payment confirmed & recorded.');
  };

  const handleCancelReturnedPayment = async (attempt: ActiveUpiAttempt) => {
    if (!uid) return;
    if (!attempt.wasAlreadyPending) {
      await deleteTransaction(uid, attempt.transactionId);
      showToast('Cancelled payment removed.');
    } else {
      showToast('Original due kept in Pending.');
    }
    clearReturnAttempt();
  };

  const handleRetryReturnedPayment = async (attempt: ActiveUpiAttempt) => {
    clearReturnAttempt();
    handleStartUpiPay({
      payeeName: attempt.payeeName,
      payeeUpiId: attempt.payeeUpiId,
      amount: String(attempt.amount),
      note: attempt.note || '',
      category: attempt.category || 'Family & Friends',
      pendingTransactionId: attempt.transactionId,
      mode: 'pay',
      rawQrPayload: attempt.deepLink,
    });
  };

  const handleUpdateBudget = async (monthlyBudget: number) => {
    if (!uid || !user) return;
    const displayName = profile?.displayName || user.displayName || user.email?.split('@')[0] || 'Account';
    const defaultUpiId = profile?.defaultUpiId || '';
    const occupation = profile?.occupation || '';
    await updateUserBudget(uid, displayName, monthlyBudget, defaultUpiId, occupation);
    setProfile((prev) =>
      prev
        ? { ...prev, monthlyBudget }
        : {
            ownerId: uid,
            displayName,
            email: user.email || '',
            monthlyBudget,
            defaultUpiId,
            occupation,
          },
    );
    showToast('Monthly budget updated.');
  };

  const handleSaveProfile = async (details: {
    displayName: string;
    occupation: string;
    monthlyBudget: number;
    defaultUpiId: string;
  }) => {
    if (!uid || !user) return;
    await updateUserBudget(
      uid,
      details.displayName,
      details.monthlyBudget,
      details.defaultUpiId,
      details.occupation,
    );
    setProfile((prev) =>
      prev
        ? { ...prev, ...details }
        : {
            ownerId: uid,
            email: user.email || '',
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

  const handleClearUserData = async (includeContacts: boolean) => {
    if (!uid) return;
    await clearAllUserData(uid, { includeContacts });
    clearReturnAttempt();
    showToast(
      includeContacts
        ? 'Database emptied. Everything is now ₹0.'
        : 'All transactions cleared. Balances are now ₹0.',
    );
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#f4f6fa] flex flex-col items-center justify-center gap-3">
        <PaisaLogo size="lg" />
        <p className="text-xs text-slate-500">Loading your ledger...</p>
      </div>
    );
  }

  if (!user) {
    return <SignInView onSignIn={handleSignIn} error={authError} />;
  }

  const pendingCount = transactions.filter((t) => t.status === 'pending').length;

  return (
    <div className="min-h-screen bg-[#f4f6fa] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-[248px] shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <PaisaLogo size="md" />
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <span className="inline-flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {item.id === 'pending' && pendingCount > 0 && (
                  <span className="font-mono text-xs text-amber-700 tabular-nums">
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200">
          <div className="flex items-center gap-3 mb-3">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Account'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-blue-700 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-900 truncate">
                {user.displayName || 'Account'}
              </p>
              <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
            </div>
          </div>
          <div className="space-y-2">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-[calc(3.5rem+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] lg:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 print:hidden">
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
              <h1 className="lg:hidden font-display text-base font-semibold text-slate-900 truncate">
                {TAB_TITLES[activeTab]}
              </h1>
            )}
            <h1 className="hidden lg:block font-display text-xl font-semibold text-slate-900 truncate whitespace-nowrap">
              {TAB_TITLES[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleNavigate('contacts')}
            aria-label="Contacts"
            className={`lg:hidden w-10 h-10 flex items-center justify-center rounded-xl transition-colors ${
              activeTab === 'contacts' ? 'text-blue-700 bg-blue-50' : 'text-slate-600 bg-slate-100'
            }`}
          >
            <Users className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setModalState({ open: true, mode: 'create' })}
            className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Log Entry</span>
            <span className="sm:hidden">Add</span>
          </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-8 pt-4 sm:pt-7 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-8">
          {activeTab === 'overview' && (
            <OverviewView
              transactions={transactions}
              contacts={contacts}
              monthlyBudget={profile?.monthlyBudget || 0}
              hideAmounts={settings.hideAmounts}
              loading={dataLoading}
              onNavigate={handleNavigate}
              onOpenNewTransaction={(defaults) =>
                setModalState({ open: true, mode: 'create', initial: defaults })
              }
              onStartUpiPay={handleStartUpiPay}
              onUpdateBudget={handleUpdateBudget}
              onSeedSampleData={handleSeedSampleData}
            />
          )}

          {activeTab === 'transactions' && (
            <TransactionsView
              transactions={transactions}
              onOpenNew={(defaults) =>
                setModalState({ open: true, mode: 'create', initial: defaults })
              }
              onEdit={(tx) => setModalState({ open: true, mode: 'edit', initial: tx })}
              onSettle={(tx) => setModalState({ open: true, mode: 'settle', initial: tx })}
              onDelete={handleDeleteTransaction}
              onStartUpiPay={handleStartUpiPay}
            />
          )}

          {activeTab === 'pending' && (
            <PendingDuesView
              transactions={transactions}
              onOpenNew={(defaults) =>
                setModalState({ open: true, mode: 'create', initial: defaults })
              }
              onSettle={(tx) => setModalState({ open: true, mode: 'settle', initial: tx })}
              onDelete={handleDeleteTransaction}
              onStartUpiPay={handleStartUpiPay}
            />
          )}

          {activeTab === 'upi' && (
            <UpiPayView
              contacts={contacts}
              upiApps={settings.upiApps}
              onEditUpiApps={() => handleNavigate('settings')}
              draft={upiDraft}
              onClearDraft={handleClearUpiDraft}
              onRecordCompleted={handleRecordUpiCompleted}
              onSavePending={handleSaveUpiPending}
              onInitiateUpiLaunch={handleInitiateUpiLaunch}
            />
          )}

          {activeTab === 'contacts' && (
            <ContactsView
              contacts={contacts}
              transactions={transactions}
              onCreateContact={handleCreateContact}
              onUpdateContact={handleUpdateContact}
              onDeleteContact={handleDeleteContact}
              onImportContacts={handleImportContacts}
              onStartUpiPay={handleStartUpiPay}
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
            />
            <div className="lg:hidden mt-6 space-y-3 print:hidden">
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full min-h-12 inline-flex items-center justify-center gap-2 text-sm font-medium text-red-700 bg-white border border-slate-200 rounded-xl"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
            </>
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              onChange={updateSettings}
              onOpenAccount={() => handleNavigate('account')}
              onSignOut={handleSignOut}
            />
          )}
        </main>
      </div>

      {menuOpen && (
        <SideMenu
          name={profile?.displayName || user.displayName || 'Account'}
          email={user.email || ''}
          activeTab={activeTab}
          pendingCount={pendingCount}
          onNavigate={handleNavigate}
          onPay={(mode) => handleStartUpiPay({ mode })}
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
        onClose={() => setModalState({ open: false, mode: 'create' })}
        onSaveCreate={handleCreateTransaction}
        onSaveEdit={handleUpdateTransaction}
        onConfirmSettle={handleConfirmSettle}
      />

      {/* Return Confirmation Prompt after opening UPI app */}
      <UpiReturnModal
        attempt={returnAttempt}
        onConfirmPaid={handleConfirmReturnedPayment}
        onRetry={handleRetryReturnedPayment}
        onKeepPending={() => {
          clearReturnAttempt();
          showToast('Kept safely in Pending Dues.');
        }}
        onCancelPayment={handleCancelReturnedPayment}
      />

      {/* Offline indicator */}
      <OfflineIndicator />

      {/* Mobile Bottom Navigation Bar (PhonePe / Paytm style with center Scan & Pay) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-2 pb-[env(safe-area-inset-bottom)] print:hidden"
      >
        <div className="grid grid-cols-5 items-center h-16">
          <button
            type="button"
            onClick={() => handleNavigate('overview')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'overview' ? 'text-blue-700' : 'text-slate-500'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] font-medium leading-none">Home</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavigate('transactions')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'transactions' ? 'text-blue-700' : 'text-slate-500'
            }`}
          >
            <ArrowLeftRight className="w-5 h-5" />
            <span className="text-[10px] font-medium leading-none">History</span>
          </button>

          <button
            type="button"
            onClick={() => handleStartUpiPay({ mode: 'scan' })}
            aria-label="Scan and Pay"
            className="flex flex-col items-center justify-center -mt-5"
          >
            <span className="w-12 h-12 rounded-full bg-blue-700 text-white border-4 border-[#f4f6fa] flex items-center justify-center shadow-sm active:scale-95 transition-transform">
              <ScanLine className="w-5 h-5" />
            </span>
            <span className="mt-1 text-[10px] font-semibold text-blue-700 leading-none whitespace-nowrap">
              Scan
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleNavigate('pending')}
            className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'pending' ? 'text-blue-700' : 'text-slate-500'
            }`}
          >
            <span className="relative">
              <Clock className="w-5 h-5" />
              {pendingCount > 0 && (
                <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-amber-600 text-white text-[9px] font-mono font-semibold flex items-center justify-center">
                  {pendingCount}
                </span>
              )}
            </span>
            <span className="text-[10px] font-medium leading-none">Pending</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavigate('account')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'account' ? 'text-blue-700' : 'text-slate-500'
            }`}
          >
            <UserCircle className="w-5 h-5" />
            <span className="text-[10px] font-medium leading-none">Account</span>
          </button>
        </div>
      </nav>

      {/* Quiet Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] left-4 right-4 text-center lg:left-auto lg:bottom-5 lg:right-5 z-50 px-4 py-2.5 text-xs font-medium text-white bg-slate-900 rounded-lg border border-slate-700"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PaisaApp />
    </ErrorBoundary>
  );
}
