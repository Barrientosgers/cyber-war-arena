// Tiny DOM helpers shared by the UI panels.

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escape text before putting it into innerHTML. (All dynamic text goes through this.) */
export function esc(text: string): string {
  return String(text).replace(/[&<>"']/g, (c) => ESCAPES[c] as string);
}

export function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element as T;
}

/** Percentage string for CSS widths, clamped to 0-100. */
export function pct(value: number): string {
  return `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
}
