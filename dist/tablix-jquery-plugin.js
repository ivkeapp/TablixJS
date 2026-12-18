/**
 * TablixJS jQuery Plugin (Standalone) v1.1.2
 * Requires TablixJS and jQuery to be loaded separately
 * (c) 2026 Ivan Zarkovic
 * Released under the MIT License.
 */
(function (factory) {
  typeof define === 'function' && define.amd ? define(factory) :
  factory();
})((function () { 'use strict';

  /**
   * Shared helpers for TablixJS core modules
   */


  /**
   * Check for an object literal ({} or Object.create(null)), also one made in another
   * frame (its Object.prototype is a different object, with no prototype of its own).
   * Arrays, DOM nodes, Dates and class instances are not plain objects.
   * @param {*} value - Value to check
   * @returns {boolean} True for a plain object
   */
  function isPlainObject(value) {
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
  function mergeOptions(defaults, overrides) {
    const result = {
      ...defaults
    };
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

  // Library version (keep in sync with package.json)
  const version = '1.1.2';

  /**
   * TablixJS jQuery plugin: the one implementation behind every jQuery entry point
   * (src/jquery/index.js, plugin-standalone.js and tablixjs-jquery.js).
   *
   * Usage:
   *   $('#myTable').tablixJS({ data, columns });          // create (chainable)
   *   $('#myTable').tablixJS('loadData', newData);         // action on every element (chainable)
   *   const rows = $('#myTable').tablixJS('getData');      // value from the first element
   *   $('#myTable').tablixJS('ready').then(table => ...);  // Promise of the first load
   *   $('#myTable').on('tablixjs:afterLoad', (event, payload, table) => ...);
   *   $('#myTable').tablixJS('destroy');
   */

  const PLUGIN_NAME = 'tablixJS';

  // Data key for storing TablixJS instances
  const DATA_KEY = 'tablixjs-instance';

  // Methods that return a value: called on the first element only, the value is returned.
  // Every other public Table method is chainable and runs on every element.
  const VALUE_METHODS = new Set(['getData', 'getOriginalData', 'getSelectedData', 'getSelectedIds', 'getSelectionCount', 'isRowSelected', 'selectAllRows', 'getPaginationInfo', 'getSearchTerm', 'getSearchInfo', 'getActiveFilters', 'getColumnFilter', 'getSortState', 'getOptions', 'getCurrentLanguage', 'getAvailableLanguages', 'hasLanguage', 't', 'formatDate', 'formatNumber']);

  // Older names that the plugin keeps accepting
  const METHOD_ALIASES = {
    reload: 'loadData',
    refresh: 'refreshTable'
  };

  // Table methods that are not part of the public API
  const HIDDEN_METHODS = new Set(['constructor', 'init']);

  // Table events sent on as jQuery events named 'tablixjs:<event>'.
  // Handlers get (event, payload, table).
  const FORWARDED_EVENTS = ['beforeLoad', 'afterLoad', 'loadError', 'beforeServerLoad', 'afterServerLoad', 'serverLoadError', 'beforeRefresh', 'afterRefresh', 'afterRender', 'beforeFilter', 'afterFilter', 'beforeSearch', 'afterSearch', 'beforeSort', 'afterSort', 'beforePageChange', 'afterPageChange', 'beforePageSizeChange', 'afterPageSizeChange', 'beforeSelect', 'afterSelect', 'selectAll', 'rowClick', 'afterExport'];

  // Older jQuery event names, sent together with the event they stand for
  const EVENT_ALIASES = {
    afterSelect: 'selectionChanged'
  };

  /**
   * Find jQuery: a global jQuery, or the 'jquery' module where require() exists
   * @returns {Function|null}
   */
  function findJQuery() {
    const root = typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : {};
    const candidates = [root.jQuery, root.$];
    if (typeof require === 'function') {
      try {
        candidates.push(require('jquery'));
      } catch (e) {
        // jQuery is optional
      }
    }
    return candidates.find(candidate => typeof candidate === 'function' && candidate.fn) || null;
  }

  /**
   * Register $.fn.tablixJS on the given jQuery
   * @param {Function} $ - jQuery
   * @param {Function} Table - TablixJS Table class
   * @returns {boolean} true when the plugin was registered
   */
  function installTablixJQuery($, Table) {
    if (typeof $ !== 'function' || !$.fn) {
      return false;
    }
    if (typeof Table !== 'function') {
      console.error('TablixJS jQuery plugin: the TablixJS Table class is not available.');
      return false;
    }

    // Loaded twice (e.g. bundle and standalone plugin): keep the tables and defaults
    // of the first registration, so destroyAll() still finds every table
    const previous = $.fn[PLUGIN_NAME];
    const registry = previous && previous._registry instanceof Map ? previous._registry : new Map();

    /**
     * @param {Object|String} [optionsOrMethod] - Options to create a table, or a method name
     * @param {...*} args - Method arguments
     * @returns {jQuery|*} The jQuery set, or the method's value for value methods
     */
    function plugin(optionsOrMethod, ...args) {
      if (typeof optionsOrMethod === 'string') {
        return callMethod(this, optionsOrMethod, args);
      }
      if (optionsOrMethod !== undefined && !isPlainObject(optionsOrMethod)) {
        console.error('TablixJS: $.fn.tablixJS() takes an options object or a method name.');
        return this;
      }
      return this.each(function () {
        initialize($(this), optionsOrMethod || {});
      });
    }
    function isPublicMethod(name) {
      return typeof name === 'string' && !name.startsWith('_') && !HIDDEN_METHODS.has(name) && typeof Table.prototype[name] === 'function';
    }
    function callMethod($set, name, args) {
      const method = METHOD_ALIASES[name] || name;
      if (method === 'getInstance') {
        return plugin.getInstance($set);
      }

      // Promise that resolves with the table when its first load is done
      if (method === 'ready') {
        const instance = $set.first().data(DATA_KEY);
        return instance ? instance.ready : Promise.reject(new Error('TablixJS: "ready" called on an element without a table.'));
      }
      if (!isPublicMethod(method)) {
        console.error(`TablixJS: Unknown method "${name}".`);
        return VALUE_METHODS.has(method) ? undefined : $set;
      }
      if (VALUE_METHODS.has(method)) {
        const $first = $set.first();
        const instance = $first.data(DATA_KEY);
        if (!instance) {
          if ($first.length) {
            console.error(`TablixJS: Cannot call method "${name}" on uninitialized element.`);
          }
          return undefined;
        }
        return instance[method](...args);
      }

      // Actions run on every element of the set
      $set.each(function () {
        const $element = $(this);
        const instance = $element.data(DATA_KEY);
        if (!instance) {
          console.error(`TablixJS: Cannot call method "${name}" on uninitialized element.`);
          return;
        }
        if (method === 'destroy') {
          destroyElement($element, instance);
          return;
        }
        const result = instance[method](...args);
        // A chained call cannot hand back the Promise: report a failure instead of leaving an
        // unhandled rejection. Use 'getInstance' to await a method.
        if (result && typeof result.then === 'function') {
          result.then(undefined, error => {
            console.error(`TablixJS: "${name}" failed:`, error);
          });
        }
      });
      return $set;
    }
    function initialize($element, options) {
      const existing = $element.data(DATA_KEY);
      if (existing) {
        console.warn('TablixJS: Reinitializing existing table instance.');
        destroyElement($element, existing);
      }
      const instance = new Table($element[0], normalizeOptions(options));
      $element.data(DATA_KEY, instance);
      registry.set($element[0], instance);
      forwardEvents($element, instance);
    }

    /**
     * $.fn.tablixJS.defaults, then the options; the older form { options: {...} } is merged on top
     */
    function normalizeOptions(options) {
      const {
        options: nested,
        ...rest
      } = options;
      const defaults = isPlainObject(plugin.defaults) ? plugin.defaults : {};
      let normalized = mergeOptions(defaults, rest);
      if (isPlainObject(nested)) {
        normalized = mergeOptions(normalized, nested);
      }
      return normalized;
    }
    function forwardEvents($element, instance) {
      FORWARDED_EVENTS.forEach(eventName => {
        instance.on(eventName, payload => {
          $element.trigger(`tablixjs:${eventName}`, [payload, instance]);
          if (EVENT_ALIASES[eventName]) {
            $element.trigger(`tablixjs:${EVENT_ALIASES[eventName]}`, [payload, instance]);
          }
        });
      });

      // The table sends beforeLoad for its first load from its constructor, before these
      // listeners exist: send it on here. The load itself is still running.
      $element.trigger('tablixjs:beforeLoad', [{
        source: 'initialization'
      }, instance]);

      // 'tablixjs:ready' once the first load and render are done (failures send 'tablixjs:loadError')
      instance.ready.then(() => {
        if ($element.data(DATA_KEY) === instance) {
          $element.trigger('tablixjs:ready', [instance]);
        }
      }, () => {});
    }
    function destroyElement($element, instance) {
      instance.destroy();
      $element.removeData(DATA_KEY);
      registry.delete($element[0]);
    }

    // Static methods and properties
    plugin.version = version;
    plugin.Table = Table;
    plugin.defaults = previous && isPlainObject(previous.defaults) ? previous.defaults : {};
    plugin._registry = registry;

    /**
     * Get the TablixJS instance of the first element
     * @param {jQuery|String|Element} element - jQuery set, selector or element
     * @returns {Table|null}
     */
    plugin.getInstance = function (element) {
      const $element = $(element).first();
      return $element.length && $element.data(DATA_KEY) || null;
    };

    /**
     * Check whether the first element has a table
     * @param {jQuery|String|Element} element - jQuery set, selector or element
     * @returns {boolean}
     */
    plugin.isInitialized = function (element) {
      return !!plugin.getInstance(element);
    };

    /**
     * Destroy every table made by the plugin, also those whose element was already
     * removed from the page
     * @returns {number} Number of tables destroyed
     */
    plugin.destroyAll = function () {
      const entries = Array.from(registry.entries());
      entries.forEach(([element, instance]) => {
        destroyElement($(element), instance);
      });
      return entries.length;
    };
    $.fn[PLUGIN_NAME] = plugin;
    return true;
  }

  /**
   * TablixJS jQuery plugin, standalone (dist/tablix-jquery-plugin.js)
   * For pages that already load TablixJS:
   * 1. Load jQuery
   * 2. Load TablixJS (window.TablixJS)
   * 3. Load this file
   *
   * It registers $.fn.tablixJS when both jQuery and TablixJS are available.
   */


  /**
   * Find the TablixJS Table class: window.TablixJS (the class, or the UMD build's
   * { Table, default }), window.Table, or the 'tablixjs' module where require() exists
   * @returns {Function|null}
   */
  function findTable() {
    const root = typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : {};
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

}));
//# sourceMappingURL=tablix-jquery-plugin.js.map
