// localStorage throws in some private modes and sandboxed frames; the game must still run.

export function load(key: string): string | null {
  try {
    return localStorage.getItem(`orbit-jump:${key}`);
  } catch {
    return null;
  }
}

export function save(key: string, value: string) {
  try {
    localStorage.setItem(`orbit-jump:${key}`, value);
  } catch {
    // Not persisted; nothing else to do.
  }
}
