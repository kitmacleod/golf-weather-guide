/** An element that index.html always has. Name its type to use more than the basics: $<HTMLInputElement>('postcode'). */
export function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`index.html has no #${id}`);
  return element as T;
}

/** The button that was clicked inside a list of buttons, if any. */
export const clickedButton = (event: Event) => (event.target as Element).closest('button');

/** Makes text safe to put in HTML. Use it for anything typed by a person or sent by a service. */
export const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export const link = (url: string, text: string) => `<a href="${escapeHtml(url)}">${escapeHtml(text)}</a>`;
export const capitalise = (text: string) => text[0].toUpperCase() + text.slice(1);
