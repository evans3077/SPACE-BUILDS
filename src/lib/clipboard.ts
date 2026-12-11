/**
 * Copies text to clipboard and resolves true ONLY when writeText succeeds.
 * Returns false when Clipboard API is unavailable or blocked so callers
 * can display an honest manual copy fallback instead of a false confirmation.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
    return false;
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
