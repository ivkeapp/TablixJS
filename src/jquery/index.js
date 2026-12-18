/**
 * TablixJS jQuery bundle (dist/tablix.jquery.js)
 * TablixJS core together with the jQuery plugin: load jQuery first, then this file.
 */

// Import TablixJS core (default export is the Table class)
import Table from '../index.js';
import { findJQuery, installTablixJQuery } from './plugin.js';

// TablixJS is the Table class; TablixJS.Table is the same class
const TablixJS = Table;
TablixJS.Table = Table;

// Expose TablixJS globally
if (typeof window !== 'undefined') {
  window.TablixJS = TablixJS;
} else if (typeof globalThis !== 'undefined') {
  globalThis.TablixJS = TablixJS;
}

const $ = findJQuery();
if ($) {
  installTablixJQuery($, Table);
} else {
  // jQuery not available - TablixJS still works, without $.fn.tablixJS
  console.warn('TablixJS jQuery wrapper: jQuery is not available. The wrapper will not be registered.');
}

// Export TablixJS as default (no named exports to avoid the UMD warning)
export default TablixJS;
