/** Presentation preference only: one date per account/device, no habit or journal data. */
export function createCelebrationReceipt(owner, storage) {
  const key = `slow-days:daily-celebration:v1:${owner}`;
  const shown = new Set();
  return {
    key,
    claim(date) {
      if (shown.has(date)) return false;
      try {
        if (storage?.getItem(key) === date) return false;
        storage?.setItem(key, date);
      } catch {
        /* Private browsing still gets in-memory deduplication. */
      }
      shown.add(date);
      return true;
    },
    clear() {
      shown.clear();
      try {
        storage?.removeItem(key);
      } catch {}
    },
  };
}
