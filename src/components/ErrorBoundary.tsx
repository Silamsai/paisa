import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { hideSplash } from '../lib/splash';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

/** A page's file could not be loaded: no internet, or the app was updated while it was open. */
const PAGE_LOAD_ERROR = /dynamically imported module|importing a module script|unable to preload/i;
const RELOADED_AT_KEY = 'paisa_reloaded_at';

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let message = 'An unexpected error occurred while loading your ledger.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string; path?: string };
      if (parsed && parsed.error) {
        if (parsed.error.includes('Quota exceeded')) {
          message =
            'Daily database quota exceeded. Quota resets at midnight Pacific time.';
        } else {
          message = `Database ${parsed.operationType || 'operation'} failed on ${parsed.path || 'record'}: ${parsed.error}`;
        }
      }
    } catch {
      if (PAGE_LOAD_ERROR.test(error.message)) {
        message = 'This page could not be loaded. Check your internet, then reload.';
      } else if (error.message) {
        message = error.message;
      }
    }
    return { hasError: true, errorMessage: message };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, errorInfo);
    hideSplash();
    // Reloading gets the updated app. Only once a minute, so it can't go round and round.
    if (PAGE_LOAD_ERROR.test(error.message) && navigator.onLine) {
      try {
        if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT_KEY)) < 60_000) return;
        sessionStorage.setItem(RELOADED_AT_KEY, String(Date.now()));
        window.location.reload();
      } catch {
        // Storage is blocked: the reload button is still there
      }
    }
  }

  private handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#ffffff] p-6">
          <div className="w-full max-w-md bg-white border border-neutral-200 rounded-xl p-8">
            <h1 className="font-display text-xl font-semibold text-neutral-900">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-neutral-600 leading-relaxed break-words">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-6 inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-on-brand bg-brand hover:bg-brand-hover rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Paisa
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
