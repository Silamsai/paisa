import { useEffect, useRef, useState } from 'react';
import type { NavTab } from '../types/finance';

/**
 * Pages and popups in the browser's history, so refresh stays on the page and Back goes one step back.
 * The page is in the address (/#cards). Each open popup adds one step on top of its page, and
 * history.state.popups says how many were open at that step.
 */
const PAGES: Record<NavTab, true> = {
  overview: true,
  search: true,
  transactions: true,
  pending: true,
  contacts: true,
  account: true,
  settings: true,
  limit: true,
  emi: true,
  repeat: true,
  cards: true,
  debts: true,
  calculator: true,
  chat: true,
  notes: true,
};

function readPage(): NavTab {
  const name = window.location.hash.slice(1);
  return Object.hasOwn(PAGES, name) ? (name as NavTab) : 'overview';
}

const addressOf = (page: NavTab) => (page === 'overview' ? '/' : `/#${page}`);
const popupsInHistory = (): number => window.history.state?.popups ?? 0;

/** Open popups, the newest last. Each one is the way to close it. */
const popups: Array<() => void> = [];
let goingBack = false;

/** Makes the history match the popups that are open. */
function matchHistory() {
  if (goingBack) return;
  const extra = popupsInHistory() - popups.length;
  if (extra > 0) {
    goingBack = true;
    window.history.go(-extra);
  }
  for (let count = popupsInHistory() + 1; count <= popups.length; count += 1) {
    window.history.pushState({ popups: count }, '');
  }
}

// Waits a moment, because one popup often closes while another opens
const matchHistorySoon = () => window.setTimeout(matchHistory, 0);

/** The page on screen, and the way to open another one. */
export function usePage(): [NavTab, (page: NavTab) => void] {
  const [page, setPage] = useState(readPage);

  useEffect(() => {
    // Opened by tapping a notification: Back then goes to Home
    if (window.location.search === '?open=reminders') {
      window.history.replaceState(null, '', '/');
      window.history.pushState(null, '', addressOf('pending'));
      setPage('pending');
    }
    // After a refresh the popups are gone
    matchHistorySoon();

    const onMove = () => {
      const wasClosing = goingBack;
      goingBack = false;
      if (!wasClosing) popups.slice(popupsInHistory()).reverse().forEach((close) => close());
      setPage(readPage());
      matchHistorySoon();
    };
    window.addEventListener('popstate', onMove);
    return () => window.removeEventListener('popstate', onMove);
  }, []);

  const open = (next: NavTab) => {
    if (next !== readPage()) {
      // The popup it was tapped in is closing, so its step becomes the new page
      if (popupsInHistory() > 0) window.history.replaceState(null, '', addressOf(next));
      else window.history.pushState(null, '', addressOf(next));
    }
    setPage(next);
  };
  return [page, open];
}

/** Lets the phone's Back button close this popup instead of leaving the page. */
export function useBackToClose(onClose: () => void, open = true) {
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const close = () => latest.current();
    popups.push(close);
    matchHistorySoon();
    return () => {
      popups.splice(popups.indexOf(close), 1);
      matchHistorySoon();
    };
  }, [open]);
}
