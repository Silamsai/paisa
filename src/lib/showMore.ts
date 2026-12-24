import { startTransition, useCallback, useEffect, useRef, useState } from 'react';

/**
 * Draws a long list in parts, so it opens at once however much is saved. Put `endRef` on an empty
 * element after the list: getting near it adds the next part. `resetKey` starts again from the top.
 */
export function useShowMore(total: number, step: number, resetKey = '') {
  const [state, setState] = useState({ key: resetKey, count: step });
  const count = state.key === resetKey ? state.count : step;
  const [end, setEnd] = useState<HTMLElement | null>(null);
  const endRef = useCallback((element: HTMLElement | null) => setEnd(element), []);
  const latest = useRef(resetKey);
  latest.current = resetKey;

  // Runs again after each part, because the end can still be in view
  useEffect(() => {
    if (!end || count >= total) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        // Scrolling and taps go first, the new part is drawn in between
        startTransition(() => setState({ key: latest.current, count: count + step }));
      },
      { rootMargin: '1000px' },
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [end, count, total, step]);

  return { count, endRef };
}
