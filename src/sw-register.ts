/**
 * Registers the offline service worker in production builds only. Over plain http (e.g. the iPad
 * on a LAN address) service workers do not exist: nothing happens and nothing is logged.
 * A new version waits until every tab of the app is closed, then takes over on the next launch.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !window.isSecureContext) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}
