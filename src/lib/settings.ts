import { useEffect, useState } from 'react';
import { VOICE_LANGUAGES } from './voice';

export type Theme = 'light' | 'dark' | 'system';

/** The three money boxes on Home. */
export const HOME_BOXES = ['in', 'out', 'balance'] as const;
export type HomeBox = (typeof HOME_BOXES)[number];

/** Preferences kept on this device only. */
export interface AppSettings {
  theme: Theme;
  /** Boxes on Home that show stars instead of the amount. */
  hiddenBoxes: HomeBox[];
  /** The round chat button on Home. */
  chatButton: boolean;
  /** What the voice assistant listens for and speaks, such as "en-IN". */
  voiceLang: string;
  /** The welcome card was answered. */
  welcomed: boolean;
}

// index.html reads the same key to avoid a white flash before the app loads
const SETTINGS_KEY = 'paisa_settings';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  hiddenBoxes: [],
  chatButton: true,
  voiceLang: 'en-IN',
  welcomed: false,
};

function readSettings(): AppSettings {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || '{}') as Partial<AppSettings>;
    return {
      theme: saved.theme === 'dark' || saved.theme === 'system' ? saved.theme : 'light',
      hiddenBoxes: HOME_BOXES.filter((box) => saved.hiddenBoxes?.includes(box)),
      chatButton: saved.chatButton !== false,
      voiceLang: VOICE_LANGUAGES.find(({ id }) => id === saved.voiceLang)?.id ?? 'en-IN',
      welcomed: saved.welcomed === true,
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
        ?.setAttribute('content', dark ? '#000000' : '#000000');
      // The phone's own opening screen takes its colour from this file
      document
        .querySelector('link[rel="manifest"]')
        ?.setAttribute('href', dark ? '/manifest.webmanifest' : '/manifest-light.webmanifest');
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [settings.theme]);

  const updateSettings = (change: Partial<AppSettings>) =>
    setSettings((prev) => ({ ...prev, ...change }));

  return { settings, updateSettings };
}
