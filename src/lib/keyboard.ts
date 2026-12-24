import { useEffect } from 'react';

/**
 * Phones slide the keyboard over the page without resizing it. This puts the covered height in
 * the --keyboard CSS variable, which .sheet and .sheet-backdrop use to stay above the keyboard.
 */
export function useKeyboardSpace() {
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const update = () => {
      // Pinch zoom also shrinks the visible area
      const covered = view.scale > 1.01 ? 0 : window.innerHeight - view.height - view.offsetTop;
      document.documentElement.style.setProperty('--keyboard', `${Math.max(0, Math.round(covered))}px`);
    };
    const onResize = () => {
      update();
      const field = document.activeElement;
      if (field?.closest('.sheet')) field.scrollIntoView({ block: 'center' });
    };
    update();
    view.addEventListener('resize', onResize);
    view.addEventListener('scroll', update);
    return () => {
      view.removeEventListener('resize', onResize);
      view.removeEventListener('scroll', update);
    };
  }, []);
}
