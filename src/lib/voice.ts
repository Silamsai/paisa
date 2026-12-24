import { useEffect, useRef, useState } from 'react';

export const VOICE_LANGUAGES = [
  { id: 'en-IN', label: 'English' },
  { id: 'hi-IN', label: 'हिन्दी (Hindi)' },
  { id: 'te-IN', label: 'తెలుగు (Telugu)' },
  { id: 'ta-IN', label: 'தமிழ் (Tamil)' },
  { id: 'kn-IN', label: 'ಕನ್ನಡ (Kannada)' },
  { id: 'ml-IN', label: 'മലയാളം (Malayalam)' },
  { id: 'mr-IN', label: 'मराठी (Marathi)' },
  { id: 'bn-IN', label: 'বাংলা (Bengali)' },
  { id: 'gu-IN', label: 'ગુજરાતી (Gujarati)' },
];

// TypeScript doesn't know this browser feature under both of its names
interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
}

function getRecognition(): (new () => Recognition) | undefined {
  const names = window as unknown as Record<string, (new () => Recognition) | undefined>;
  return names.SpeechRecognition ?? names.webkitSpeechRecognition;
}

const NO_VOICE = "Voice doesn't work in this browser. Open Paisa in Chrome, or use the microphone on your keyboard.";
const ERRORS: Record<string, string> = {
  'not-allowed': 'The microphone is blocked. Allow it for Paisa in your browser settings.',
  'service-not-allowed': NO_VOICE,
  'audio-capture': 'No microphone was found.',
  network: 'Voice needs the internet. Check it and try again.',
  'language-not-supported': "This phone can't listen in that language. Pick another one in Settings.",
};

export type VoiceState = 'off' | 'listening' | 'thinking' | 'speaking';

/** Listens, gives what was said to `onHeard`, and reads answers out loud. */
export function useVoice(lang: string, onHeard: (text: string) => void, onError: (message: string) => void) {
  const [state, setState] = useState<VoiceState>('off');
  const [hearing, setHearing] = useState('');
  const recognition = useRef<Recognition | null>(null);
  // Kept, because Chrome forgets to say when a text ends once nothing points at it
  const spoken = useRef<SpeechSynthesisUtterance[]>([]);
  // Goes up at every step, so a late answer from an earlier step is ignored
  const step = useRef(0);
  const callbacks = useRef({ onHeard, onError });
  useEffect(() => {
    callbacks.current = { onHeard, onError };
  });

  const next = () => {
    step.current += 1;
    recognition.current?.abort();
    recognition.current = null;
    window.speechSynthesis?.cancel();
    setHearing('');
    return step.current;
  };

  const stop = () => {
    next();
    setState('off');
  };

  const listen = () => {
    const mine = next();
    const Recognizer = getRecognition();
    if (!Recognizer) {
      setState('off');
      callbacks.current.onError(NO_VOICE);
      return;
    }
    const listener = new Recognizer();
    let said = '';
    listener.lang = lang;
    listener.interimResults = true;
    listener.onresult = ({ results }) => {
      if (mine !== step.current) return;
      said = Array.from(results, (result) => result[0].transcript).join(' ').trim();
      setHearing(said);
    };
    listener.onerror = ({ error }) => {
      if (mine !== step.current) return;
      if (ERRORS[error]) callbacks.current.onError(ERRORS[error]);
    };
    listener.onend = () => {
      if (mine !== step.current) return;
      recognition.current = null;
      setHearing('');
      // Nobody spoke, so it stops by itself
      setState(said ? 'thinking' : 'off');
      if (said) callbacks.current.onHeard(said);
    };
    recognition.current = listener;
    try {
      listener.start();
      setState('listening');
    } catch {
      setState('off');
      callbacks.current.onError(NO_VOICE);
    }
  };

  /** Reads it out, then listens again. */
  const speak = (text: string) => {
    const mine = next();
    const speech = window.speechSynthesis;
    // Browsers stop in the middle of a long text, so each sentence is separate
    const sentences = text
      .replace(/([.!?।])\s+/g, '$1\n')
      .split('\n')
      .filter((sentence) => /[\p{L}\p{N}]/u.test(sentence));
    if (!speech || sentences.length === 0) {
      listen();
      return;
    }
    setState('speaking');
    spoken.current = sentences.map((sentence, index) => {
      const words = new SpeechSynthesisUtterance(sentence);
      words.lang = lang;
      if (index === sentences.length - 1) {
        words.onend = words.onerror = () => {
          if (mine === step.current) listen();
        };
      }
      speech.speak(words);
      return words;
    });
  };

  /** Call from a tap: iPhones only talk later if they were asked to during one. */
  const start = () => {
    window.speechSynthesis?.speak(new SpeechSynthesisUtterance(''));
    listen();
  };

  useEffect(
    () => () => {
      step.current += 1;
      recognition.current?.abort();
      window.speechSynthesis?.cancel();
    },
    [],
  );

  return { state, hearing, start, stop, speak };
}
