/**
 * Shared helpers for TablixJS core modules
 */

const HTML_ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
};

/**
 * Escape a value for use in HTML text and in quoted attribute values
 * @param {*} value - Value to escape (null/undefined become an empty string)
 * @returns {string} Escaped string
 */
export function escapeHtml(value) {
  if (value == null) return '';
  return String(value).replace(/[&<>"']/g, char => HTML_ESCAPES[char]);
}

// 'YYYY-MM-DD' with nothing after it
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Convert a value to a Date.
 * A date-only string such as '2024-01-01' is read as local midnight, not UTC midnight,
 * so it shows the same calendar day in every time zone.
 * @param {Date|string|number} value - Value to convert
 * @returns {Date} Date (may be an invalid Date)
 */
export function toDate(value) {
  if (value instanceof Date) return value;
  if (typeof value === 'string') {
    const match = DATE_ONLY.exec(value.trim());
    if (match) {
      return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    }
  }
  return new Date(value);
}
