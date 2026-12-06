// The installed web app (iPhone «На экран Домой», Android «Установить»): sw.js (written by tools/build.mjs) keeps the
// game offline and fetches a new build when the app comes back to the screen. A new build takes over at once, and
// the page reloads into it on the menu or the map list — never in a fight. Off on the dev server and in the APK.
const build = document.documentElement.dataset.build;
let ready = false;
export const version = document.documentElement.dataset.version || 'dev';

export function initPwa(canReload) {
  if (!build || !('serviceWorker' in navigator) || window.Capacitor) return;
  navigator.storage?.persist?.().catch(() => {}); // ask the browser to keep the save
  const had = !!navigator.serviceWorker.controller; // the very first install is not an update
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { ready = true; reloadIfSafe(canReload); } });
  navigator.serviceWorker.register('sw.js').then(reg => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
}
export function reloadIfSafe(canReload) { if (ready && canReload()) location.reload(); }
