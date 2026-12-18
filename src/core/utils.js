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

// Elements that handle their own clicks: a click on them must not select the row
const INTERACTIVE_SELECTOR = [
  'a[href]', 'button', 'input', 'select', 'textarea', 'label', 'summary',
  '[contenteditable=""]', '[contenteditable="true"]', '[data-tablix-no-select]'
].join(', ');

/**
 * Check whether an event started on a link, button, form field or other element
 * that handles its own clicks (or one marked with data-tablix-no-select)
 * @param {EventTarget} target - Event target
 * @param {Element} [boundary] - Only count elements inside this one (e.g. the row)
 * @returns {boolean} True when the row should ignore the event
 */
export function isInteractiveTarget(target, boundary) {
  const element = target && target.nodeType === 3 ? target.parentElement : target;
  if (!element || typeof element.closest !== 'function') return false;
  const interactive = element.closest(INTERACTIVE_SELECTOR);
  return !!interactive && (!boundary || boundary.contains(interactive));
}

// Text a spreadsheet would run as a formula
const FORMULA_START = /^[=+\-@\t\r]/;
// Signed numbers and phone numbers ("-5", "+381 11 123 4567") are data, not formulas
const SIGNED_NUMBER = /^[+-][\d\s().,]*$/;

/**
 * Format one CSV field (RFC 4180): fields with a comma, quote or line break are quoted.
 * Text starting like a formula (=, +, -, @) gets a leading ' so a spreadsheet shows it as text.
 * @param {*} value - Cell value
 * @returns {string} CSV field
 */
export function toCsvField(value) {
  if (value === null || value === undefined) return '';

  let text;
  if (value instanceof Date) {
    text = isNaN(value.getTime()) ? '' : value.toISOString();
  } else if (typeof value === 'object') {
    text = JSON.stringify(value);
  } else {
    text = String(value);
  }

  if (typeof value === 'string' && FORMULA_START.test(text) && !SIGNED_NUMBER.test(text)) {
    text = "'" + text;
  }

  if (/[",\r\n]/.test(text)) {
    text = '"' + text.replace(/"/g, '""') + '"';
  }
  return text;
}

/**
 * Check for an object literal ({} or Object.create(null)), also one made in another
 * frame (its Object.prototype is a different object, with no prototype of its own).
 * Arrays, DOM nodes, Dates and class instances are not plain objects.
 * @param {*} value - Value to check
 * @returns {boolean} True for a plain object
 */
export function isPlainObject(value) {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === null || Object.getPrototypeOf(proto) === null;
}

// Keys that would change an object's prototype instead of setting an option
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Merge options into defaults without changing either object.
 * Nested plain objects are merged key by key, so { controls: { position: 'bottom' } }
 * keeps the other control defaults. Arrays, functions and other values replace the
 * default as they are. A key set to undefined keeps the default.
 * @param {Object} defaults - Default options
 * @param {Object} overrides - Options to apply on top
 * @returns {Object} New merged options object
 */
export function mergeOptions(defaults, overrides) {
  const result = { ...defaults };
  if (!isPlainObject(overrides)) return result;

  Object.keys(overrides).forEach(key => {
    const value = overrides[key];
    if (value === undefined || UNSAFE_KEYS.has(key)) return;

    if (isPlainObject(value)) {
      result[key] = mergeOptions(isPlainObject(result[key]) ? result[key] : {}, value);
    } else {
      result[key] = value;
    }
  });

  return result;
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
