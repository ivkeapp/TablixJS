/**
 * TablixJS jQuery plugin, standalone (dist/tablix-jquery-plugin.js)
 * For pages that already load TablixJS:
 * 1. Load jQuery
 * 2. Load TablixJS (window.TablixJS)
 * 3. Load this file
 *
 * It registers $.fn.tablixJS when both jQuery and TablixJS are available.
 */

import { findJQuery, installTablixJQuery } from './plugin.js';

/**
 * Find the TablixJS Table class: window.TablixJS (the class, or the UMD build's
 * { Table, default }), window.Table, or the 'tablixjs' module where require() exists
 * @returns {Function|null}
 */
function findTable() {
  const root = typeof globalThis !== 'undefined' ? globalThis
    : (typeof window !== 'undefined' ? window : {});
  const candidates = [root.TablixJS, root.Table];

  if (typeof require === 'function') {
    try {
      candidates.push(require('tablixjs'));
    } catch (e) {
      // Not installed as a module
    }
  }

  for (const candidate of candidates) {
    if (!candidate) continue;
    const Table = candidate.Table || candidate.default || candidate;
    // window.Table may belong to another library: check that this is TablixJS
    if (typeof Table === 'function' && Table.prototype && typeof Table.prototype.refreshTable === 'function') {
      return Table;
    }
  }
  return null;
}

const $ = findJQuery();
if ($) {
  const Table = findTable();
  if (Table) {
    installTablixJQuery($, Table);
  } else {
    console.warn('TablixJS jQuery plugin: TablixJS is not available. Please load TablixJS before this plugin.');
  }
}
