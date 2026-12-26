export const $ = (id) => document.getElementById(id);

/** Makes text safe to put in HTML. Use it for anything typed by a person or sent by a service. */
export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export const link = (url, text) => `<a href="${escapeHtml(url)}">${escapeHtml(text)}</a>`;
export const capitalise = (text) => text[0].toUpperCase() + text.slice(1);
