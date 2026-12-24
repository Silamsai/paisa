import { useEffect, useState } from 'react';
import { UPI_APPS, type UpiAppId } from './upi';

export type Theme = 'light' | 'dark' | 'system';

/** Preferences kept on this device only. */
export interface AppSettings {
  theme: Theme;
  hideAmounts: boolean;
  upiApps: UpiAppId[];
}

// index.html reads the same key to avoid a white flash before the app loads
const SETTINGS_KEY = 'paisa_settings';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  hideAmounts: false,
  upiApps: ['gpay', 'phonepe', 'paytm', 'supermoney'],
};

function readSettings(): AppSettings {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || '{}') as Partial<AppSettings>;
    const apps = Array.isArray(saved.upiApps)
      ? UPI_APPS.map((a) => a.id).filter((id) => saved.upiApps?.includes(id))
      : DEFAULT_SETTINGS.upiApps;
    return {
      theme: saved.theme === 'dark' || saved.theme === 'system' ? saved.theme : 'light',
      hideAmounts: saved.hideAmounts === true,
      upiApps: apps,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function useSettings() {
  const [settings, setSettings] = useState<AppSettings>(readSettings);

  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Storage unavailable: settings last until the app closes
    }
  }, [settings]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', dark);
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', dark ? '#131c2b' : '#1d4ed8');
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [settings.theme]);

  const updateSettings = (change: Partial<AppSettings>) =>
    setSettings((prev) => ({ ...prev, ...change }));

  return { settings, updateSettings };
}
