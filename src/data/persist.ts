/**
 * Asks the browser not to clear this app's data when space runs low. It may
 * decline, and may change its mind later, so this is repeated on every launch.
 */
export function requestPersistence(): void {
  if (typeof navigator === 'undefined') return;
  navigator.storage?.persist?.().catch(() => {});
}
