/** How long the logo animation in index.html takes, counted from when the page opened. */
const ANIMATION_MS = 1300;
const FADE_MS = 250;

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
