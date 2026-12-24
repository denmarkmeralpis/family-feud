/** Call from a user gesture, or the browser refuses. */
export function enterFullscreen(): void {
  const el = document.documentElement;
  if (document.fullscreenElement || typeof el.requestFullscreen !== 'function') return;
  try {
    el.requestFullscreen().catch(() => {});
  } catch {
    // Fullscreen is a nicety; some embeds and browsers refuse it.
  }
}

export function toggleFullscreen(): void {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else enterFullscreen();
}
