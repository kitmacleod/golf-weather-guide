// Saved on this device only. Browsers can refuse to store anything, and the app must still work then.

export function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

export function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Full or not allowed: carry on without saving.
  }
}

export function removeWhere(matches) {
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
export function leaveMessage(text) {
  try {
    sessionStorage.setItem(MESSAGE, text);
  } catch {
    // The page reloads without the message.
  }
}

export function takeMessage() {
  try {
    const text = sessionStorage.getItem(MESSAGE);
    sessionStorage.removeItem(MESSAGE);
    return text;
  } catch {
    return null;
  }
}
