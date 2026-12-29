// Saved on this device only. Browsers can refuse to store anything, and the app must still work then.

/** What was saved, unchecked: people can edit it and older versions of the app wrote it. */
export function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Full or not allowed: carry on without saving.
  }
}

export function removeWhere(matches: (key: string) => boolean): void {
  try {
    Object.keys(localStorage)
      .filter(matches)
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // Not allowed: there is nothing to remove.
  }
}

const MESSAGE = 'golf-said';

/** Leaves a message for the page to show after it reloads. */
export function leaveMessage(text: string): void {
  try {
    sessionStorage.setItem(MESSAGE, text);
  } catch {
    // The page reloads without the message.
  }
}

export function takeMessage(): string | null {
  try {
    const text = sessionStorage.getItem(MESSAGE);
    sessionStorage.removeItem(MESSAGE);
    return text;
  } catch {
    return null;
  }
}
