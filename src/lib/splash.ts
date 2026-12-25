/** How long the logo animation in index.html takes, counted from when the page opened. */
const ANIMATION_MS = 2700;
const FADE_MS = 250;

/** Seconds until the opening logo is done, or 0 when it is already gone. Other animations start then. */
export function splashWait(): number {
  return document.getElementById('splash') ? Math.max(0, (ANIMATION_MS - performance.now()) / 1000) : 0;
}

/** Fades out the opening logo once the app is ready, after letting its animation finish. */
export function hideSplash() {
  const splash = document.getElementById('splash');
  if (!splash) return;
  window.setTimeout(
    () => {
      splash.classList.add('gone');
      window.setTimeout(() => splash.remove(), FADE_MS);
    },
    Math.max(0, ANIMATION_MS - performance.now()),
  );
}
