import DataManager from './DataManager.js';
import Renderer from './Renderer.js';
import EventManager from './EventManager.js';
import PaginationManager from './PaginationManager.js';
import SortingManager from './SortingManager.js';
import ColumnManager from './ColumnManager.js';
import FilterManager from './FilterManager.js';
import FilterUI from './FilterUI.js';
import SearchManager from './SearchManager.js';
import SelectionManager from './SelectionManager.js';
import VirtualScrollManager from './VirtualScroll.js';
import Localization from './Localization.js';
import StateManager from './StateManager.js';
import { mergeOptions, isPlainObject } from './utils.js';
import { frenchTranslations } from '../locales/fr.js';
import { spanishTranslations } from '../locales/es.js';
import { serbianTranslations } from '../locales/sr.js';

// Numbers the tables on the page, so element ids stay unique with several tables
let tableCount = 0;

export default class Table {
  constructor(container, options = {}) {
    this.container = typeof container === 'string' ? document.querySelector(container) : container;
    // Prefix for the ids of this table's elements (labels need ids)
    this._uid = `tablix-${++tableCount}`;
    // Nested option groups are merged with their defaults, so passing
    // { controls: { position: 'bottom' } } keeps the other control defaults
    this.options = mergeOptions({
      // Default options
      pagination: {
        enabled: true,
        pageSize: 10,
        mode: 'client', // 'client' or 'server'
        showPageNumbers: true,
        maxPageNumbers: 5,
        showFirstLast: true,
        showPrevNext: true,
        showPageSizes: false,
        pageSizeOptions: [10, 25, 50, 100],
        serverDataLoader: null
      },
      // Sorting options
      sorting: {
        enabled: true,
        mode: 'client', // 'client' or 'server'
        serverSortLoader: null,
        defaultSortType: 'auto',
        caseSensitive: false,
        nullsFirst: false
      },
      // Filtering options
      filtering: {
        enabled: true,
        mode: 'client', // 'client' or 'server'
        serverFilterLoader: null,
        debounceDelay: 300,
        showBadges: true,
        showTooltips: true
      },
      // Control panels
      controls: {
        enabled: true,  // Enable by default to show search
        search: true,
        pagination: true,
        pageSize: true,
        refresh: true,
        export: false,
        position: 'top' // 'top', 'bottom', 'both'
      },
      search: {
        enabled: true,
        placeholder: null, // Will use localized string if not provided
        searchDelay: 300, // Debounce delay in milliseconds
        minLength: 1, // Minimum characters before search starts
        caseSensitive: false
      },
      // Selection options
      selection: {
        enabled: false,  // Default: selection is disabled
        mode: 'single',  // 'single' or 'multi'
        dataIdKey: 'id'  // Key to use as stable row identifier
      },
      // Virtual scrolling options
      virtualScroll: {
        enabled: false,
        buffer: 10, // Number of rows to render above/below viewport
        rowHeight: null, // Auto-detected if null
        containerHeight: 400 // Default container height in pixels
      },
      // Localization options
      language: 'en',
      translations: {}
    }, options);

    // Initialize localization first (before other managers that might use it)
    this.localization = new Localization();
    
    // Auto-load common language packs for developer convenience
    this.localization.addTranslations('fr', frenchTranslations);
    this.localization.addTranslations('es', spanishTranslations);
    this.localization.addTranslations('sr', serbianTranslations);
    
    // Set language and translations if provided
    if (this.options.language) {
      this.localization.setLanguage(this.options.language);
    }
    
    // Add custom translations if provided (these will override auto-loaded ones)
    if (this.options.translations) {
      Object.keys(this.options.translations).forEach(lang => {
        this.localization.addTranslations(lang, this.options.translations[lang]);
      });
    }

    // Initialize managers
    this.eventManager = new EventManager();
    this.columnManager = new ColumnManager(this);
    this.dataManager = new DataManager(this, this.options.data || []);
    this.renderer = new Renderer(this);
    
    // Initialize state manager for server-side operations
    this.stateManager = new StateManager(this);
    
    // Initialize columns if provided
    if (this.options.columns) {
      this.columnManager.initializeColumns(this.options.columns);
    }
    
    // Initialize pagination if enabled
    if (this.options.pagination && this.options.pagination.enabled !== false) {
      this.paginationManager = new PaginationManager(this, this.options.pagination);
      // Sync initial page size with state manager
      this.stateManager.updatePagination({ 
        pageSize: this.options.pagination.pageSize || 10 
      });
    }

    // Initialize sorting if enabled
    if (this.options.sorting && this.options.sorting.enabled !== false) {
      this.sortingManager = new SortingManager(this, this.options.sorting);
    }

    // Initialize filtering if enabled
    if (this.options.filtering && this.options.filtering.enabled !== false) {
      this.filterManager = new FilterManager(this, this.options.filtering);
      this.filterUI = new FilterUI(this.filterManager);
    }

    // Initialize search if enabled
    if (this.options.search && this.options.search.enabled !== false) {
      this.searchManager = new SearchManager(this, this.options.search);
    }

    // Initialize selection if enabled
    if (this.options.selection) {
      this.selectionManager = new SelectionManager(this, this.options.selection);
    }

    // Initialize virtual scrolling
    if (this.options.virtualScroll) {
      this.virtualScrollManager = new VirtualScrollManager(this, this.options.virtualScroll);
    }

    // Number of the newest server request (see _loadServerData)
    this._serverRequestId = 0;

    // Resolves with the table when the first load and render are done, rejects if they fail:
    // await table.ready before calling methods that need the data
    this.ready = this.init();
    // Code that never awaits ready must not get an "unhandled rejection" error
    this.ready.catch(() => {});
  }

  async init() {
    try {
      // Initialize search manager
      if (this.searchManager) {
        this.searchManager.init();
      }

      // Determine if we're using server-side operations
      const isServerMode = this._isServerMode();
      
      // Trigger beforeLoad hook for initial data
      this.eventManager.trigger('beforeLoad', { source: 'initialization' });
      
      if (isServerMode) {
        // For server mode, load initial data through unified request
        await this._loadServerData();
      } else {
        // For client mode, just refresh with local data
        await this.refreshTable();
      }

      // The table may have been destroyed while the initial load was running
      if (this._destroyed) {
        return this;
      }

      // Mark state as initialized
      this.stateManager.markInitialized();
      
      // Trigger afterLoad hook with consistent payload format
      const loadedData = this.dataManager.getData();
      this.eventManager.trigger('afterLoad', { data: loadedData, source: 'initialization' });
      
      // Explicitly trigger afterRender to ensure selection works on first load
      this.eventManager.trigger('afterRender');
      return this;
    } catch (error) {
      if (this._destroyed) {
        return this;
      }
      console.error('Failed to initialize table:', error);
      this.eventManager.trigger('loadError', { error, source: 'initialization' });
      if (this.renderer && this.renderer.renderError) {
        this.renderer.renderError(error);
      }
      // Reject table.ready
      throw error;
    }
  }

  /**
   * Check if any feature is using server mode
   * @private
   */
  _isServerMode() {
    return (this.options.pagination && this.options.pagination.mode === 'server') ||
           (this.options.sorting && this.options.sorting.mode === 'server') ||
           (this.options.filtering && this.options.filtering.mode === 'server');
  }

  /**
   * Check whether the rows are drawn by virtual scrolling. It shows all rows held in the
   * browser in one scrolling list, so there are no pages. In server mode the server sends
   * one page at a time: those rows are rendered normally, with pagination.
   * @private
   */
  _isVirtualScrolling() {
    return !!(this.virtualScrollManager &&
      this.virtualScrollManager.isEnabled() &&
      !this._isServerMode());
  }

  /**
   * Choose the server loader for a request. Every loader gets the full params (page, sort,
   * filters, search), so any of them can answer any request.
   * Priority: serverFilterLoader while a filter is active, serverSortLoader while a sort is
   * active, otherwise serverDataLoader; without one, whichever loader is configured.
   * @param {Object} params - Server params
   * @returns {Function|null}
   * @private
   */
  _pickServerLoader(params) {
    const { filtering, sorting, pagination } = this.options;
    const filterLoader = filtering && filtering.mode === 'server' && typeof filtering.serverFilterLoader === 'function'
      ? filtering.serverFilterLoader : null;
    const sortLoader = sorting && sorting.mode === 'server' && typeof sorting.serverSortLoader === 'function'
      ? sorting.serverSortLoader : null;
    const dataLoader = pagination && typeof pagination.serverDataLoader === 'function'
      ? pagination.serverDataLoader : null;

    if (filterLoader && params.filters && Object.keys(params.filters).length > 0) {
      return filterLoader;
    }
    if (sortLoader && params.sort && params.sort.column) {
      return sortLoader;
    }
    return dataLoader || filterLoader || sortLoader;
  }

  /**
   * Unified server data loading
   * Ensures only one request is made with all current state (pagination, sort, filter, search)
   * @private
   */
  async _loadServerData() {
    // Update state manager with current search term
    if (this.searchManager) {
      this.stateManager.updateSearch(this.searchManager.currentSearchTerm);
    }

    // Get unified parameters from state manager
    const params = this.stateManager.getServerParams();

    // Number every request: when a newer one was sent meanwhile (fast typing, quick page
    // clicks), this one's answer is out of date and must not replace the table
    const requestId = ++this._serverRequestId;

    this._setLoading(true);
    this.eventManager.trigger('beforeServerLoad', params);

    try {
      const loader = this._pickServerLoader(params);
      if (!loader) {
        throw new Error('No server data loader configured for server-side operations');
      }
      const result = await loader(params);

      if (this._isStaleRequest(requestId)) {
        return null;
      }

      if (!result || !Array.isArray(result.data)) {
        throw new Error('TablixJS: the server loader must return { data: [...], totalRows: number }');
      }

      // Update data manager with server response
      this.dataManager.setServerData(result.data, result.totalRows);

      // Update state manager with total rows
      this.stateManager.updatePagination({ totalRows: result.totalRows });

      // Update pagination manager info
      if (this.paginationManager) {
        this.paginationManager.updatePaginationInfo(result.totalRows);
      }

      // Loading ends before the render, so the new pagination bar has no loading text
      this._setLoading(false, { render: false });

      // Render the table with the loaded data
      this.renderer.renderTable(result.data);

      this.eventManager.trigger('afterServerLoad', { params, result });

      return result.data;
    } catch (error) {
      // A newer request is running: it decides what the table shows
      if (this._isStaleRequest(requestId)) {
        return null;
      }
      this._setLoading(false);
      this.eventManager.trigger('serverLoadError', { params, error });
      throw error;
    }
  }

  /**
   * Check whether a server request was replaced by a newer one (or the table is gone)
   * @private
   */
  _isStaleRequest(requestId) {
    return this._destroyed || requestId !== this._serverRequestId;
  }

  /**
   * Mark the table as loading from the server, or done loading
   * @private
   * @param {boolean} isLoading - Loading state
   * @param {Object} [options]
   * @param {boolean} [options.render=true] - Re-render the pagination bar (it shows "Loading...")
   */
  _setLoading(isLoading, { render = true } = {}) {
    this.stateManager.updateLoading(isLoading);
    if (this.paginationManager) {
      this.paginationManager.isLoading = isLoading;
    }

    const wrapper = this.container ? this.container.querySelector('.tablix-wrapper') : null;
    if (wrapper) {
      if (isLoading) {
        wrapper.setAttribute('aria-busy', 'true');
      } else {
        wrapper.removeAttribute('aria-busy');
      }
    }

    if (render && this.renderer) {
      this.renderer.renderPagination();
    }
  }

  /**
   * Refresh the table with current data and pagination
   */
  async refreshTable() {
    // A pending operation may finish after destroy(): there is nothing left to render
    if (this._destroyed) {
      return;
    }

    let dataToRender;

    // Check if we're in server mode
    const isServerMode = this._isServerMode();
    
    if (isServerMode) {
      // Server mode: one request with the current state. A change made while the first load
      // is still running sends its own request, and only the newest answer is shown.
      await this._loadServerData();
      return; // _loadServerData already renders the table
    }
    
    if (this._isVirtualScrolling()) {
      // Virtual scrolling mode - get all data for virtual scrolling manager
      dataToRender = this.dataManager.getData();
      
      // Initialize or update virtual scrolling with full dataset
      this.virtualScrollManager.updateData(dataToRender);
      
      // Render the table structure first (without data rows)
      this.renderer.renderTable([], true); // Pass empty array and virtualMode flag
      
      // Initialize virtual scrolling after table structure is ready
      this.virtualScrollManager.init(dataToRender);
    } else if (this.paginationManager) {
      // Traditional pagination mode (client-side)
      dataToRender = await this.paginationManager.getPageData();
      if (this._destroyed) {
        return;
      }
      this.renderer.renderTable(dataToRender);
    } else {
      // No pagination, show all data (traditional mode)
      dataToRender = this.dataManager.getData();
      this.renderer.renderTable(dataToRender);
    }
  }

  /**
   * Show the rows for the current filters, search and sort, rendering once.
   * Client mode rebuilds the rows from the original data; server mode sends one request
   * with the current state.
   * @private
   * @param {Object} [options]
   * @param {boolean} [options.resetPage=true] - Go back to the first page
   */
  async _applyDataState({ resetPage = true } = {}) {
    if (this._destroyed) {
      return;
    }

    if (!this._isServerMode()) {
      this.dataManager.recompute();
    }

    // Both modes: the pagination bar and the server request must agree on the page
    if (this.paginationManager) {
      if (resetPage) {
        this.paginationManager.resetPage();
      } else {
        this.paginationManager.updatePaginationInfo();
      }
    }

    await this.refreshTable();
  }

  /**
   * Load new data into the table
   * Supports multiple data sources:
   * - Array: loadData([{id: 1, name: 'John'}])
   * - URL string: loadData('/api/data')
   * - Async function: loadData(() => fetch('/api/data').then(r => r.json()))
   * @param {Array|string|Function} source - Data source
   */
  async loadData(source) {
    try {
      // Trigger beforeLoad hook
      this.eventManager.trigger('beforeLoad', { source });

      let data;

      // Handle different data source types
      if (Array.isArray(source)) {
        // Direct array data
        data = source;
      } else if (typeof source === 'string') {
        // URL string - fetch data
        data = await this._fetchFromUrl(source);
      } else if (typeof source === 'function') {
        // Custom async function
        data = await source();
      } else {
        throw new Error('Invalid data source. Expected array, URL string, or function.');
      }

      // Validate data
      if (!Array.isArray(data)) {
        throw new Error('Data source must resolve to an array.');
      }

      // Update data (active filters, search and sort apply to the new rows) and refresh table
      this.dataManager.setData(data);
      await this.refreshTable();
      
      // Trigger afterLoad hook
      this.eventManager.trigger('afterLoad', { data, source });

    } catch (error) {
      // Handle loading errors
      console.error('Error loading data:', error);
      this.eventManager.trigger('loadError', { error, source });
      
      // Render error state
      if (this.renderer && this.renderer.renderError) {
        this.renderer.renderError(error);
      }
      
      // Re-throw for caller handling
      throw error;
    }
  }

  /**
   * Internal method to fetch data from URL
   * @private
   */
  async _fetchFromUrl(url) {
    if (typeof fetch === 'undefined') {
      throw new Error('fetch is not available. Please use a modern browser or provide a polyfill.');
    }

    const response = await fetch(url);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status} - ${response.statusText}`);
    }

    const data = await response.json();
    return data;
  }

  /**
   * Filter data by criteria
   */
  async filter(criteria) {
    this.dataManager.currentFilters = criteria || {};
    await this._applyDataState();
    if (this._destroyed) {
      return;
    }
    this.eventManager.trigger('afterFilter', criteria);
  }

  /**
   * Sort data by column
   * @param {string} columnName - Column to sort by
   * @param {string|null} direction - 'asc', 'desc', or null (unsorted)
   */
  async sort(columnName, direction = 'asc') {
    if (this.sortingManager) {
      await this.sortingManager.sort(columnName, direction);
    } else {
      // Fallback to legacy sorting
      this.dataManager.currentSorts = direction ? [{ column: columnName, direction }] : [];
      await this._applyDataState();
      if (this._destroyed) {
        return;
      }
      this.eventManager.trigger('afterSort', [{ column: columnName, direction }]);
    }
  }

  /**
   * Toggle sort for a column (handles click cycling)
   */
  async toggleSort(columnName) {
    if (this.sortingManager) {
      await this.sortingManager.toggleSort(columnName);
    }
  }

  /**
   * Clear all sorting
   */
  async clearSorting() {
    if (this.sortingManager) {
      await this.sortingManager.clearSorting();
    } else {
      // Fallback to legacy sorting
      this.dataManager.currentSorts = [];
      await this._applyDataState();
      if (this._destroyed) {
        return;
      }
      this.eventManager.trigger('afterSort', []);
    }
  }

  /**
   * Get current sort state
   */
  getSortState() {
    if (this.sortingManager) {
      return this.sortingManager.getSortState();
    }
    return { sort: null, mode: 'client' };
  }

  /**
   * Clear all filters: the simple ones from filter() and the column filters.
   * The search term stays; use clearSearch() for it.
   */
  async clearFilters() {
    this.dataManager.currentFilters = {};

    // Column filters: clearAllFilters() renders and fires afterFilter itself
    if (this.filterManager && this.filterManager.columnFilters.size > 0) {
      await this.filterManager.clearAllFilters();
      return;
    }

    await this._applyDataState();
    if (this._destroyed) {
      return;
    }
    this.eventManager.trigger('afterFilter', {});
  }

  // ===== FILTERING API =====

  /**
   * Apply filter to a specific column
   * @param {string} columnName - Column to filter
   * @param {Object} filterConfig - Filter configuration
   * @example
   * table.applyFilter('status', { type: 'value', values: ['Active', 'Pending'] });
   * table.applyFilter('name', { type: 'condition', conditions: [{ operator: 'beginsWith', value: 'A' }] });
   */
  async applyFilter(columnName, filterConfig) {
    if (this.filterManager) {
      await this.filterManager.applyFilter(columnName, filterConfig);
    } else {
      console.warn('TablixJS: Filtering is not enabled. Set filtering.enabled to true in options.');
    }
  }

  /**
   * Clear filter for a specific column
   * @param {string} columnName - Column to clear filter for
   */
  async clearFilter(columnName) {
    if (this.filterManager) {
      await this.filterManager.clearFilter(columnName);
    }
  }

  /**
   * Clear all filters
   */
  async clearAllFilters() {
    if (this.filterManager) {
      await this.filterManager.clearAllFilters();
    } else {
      // Fallback to legacy method
      this.dataManager.currentFilters = {};
      await this._applyDataState();
      if (this._destroyed) {
        return;
      }
      this.eventManager.trigger('afterFilter', {});
    }
  }

  /**
   * Get active filters
   * @returns {Object} Active filters by column
   */
  getActiveFilters() {
    return this.filterManager ? this.filterManager.getActiveFilters() : {};
  }

  /**
   * Get filter state for a column
   * @param {string} columnName - Column name
   * @returns {Object|null} Filter state
   */
  getColumnFilter(columnName) {
    return this.filterManager ? this.filterManager.getColumnFilter(columnName) : null;
  }

  // ===== SEARCH API =====

  /**
   * Set search term programmatically
   * @param {string} searchTerm - Search term
   */
  async setSearchTerm(searchTerm) {
    if (this.searchManager) {
      await this.searchManager.setSearchTerm(searchTerm);
    } else {
      console.warn('TablixJS: Search is not enabled. Set search.enabled to true in options.');
    }
  }

  /**
   * Get current search term
   * @returns {string} Current search term
   */
  getSearchTerm() {
    return this.searchManager ? this.searchManager.getSearchTerm() : '';
  }

  /**
   * Clear search
   */
  async clearSearch() {
    if (this.searchManager) {
      await this.searchManager.clearSearch();
    }
  }

  /**
   * Get search information
   * @returns {Object} Search results information
   */
  getSearchInfo() {
    return this.searchManager ? this.searchManager.getSearchInfo() : null;
  }

  // ===== PAGINATION API =====

  /**
   * Go to next page
   */
  async nextPage() {
    if (this.paginationManager) {
      await this.paginationManager.nextPage();
    }
  }

  /**
   * Go to previous page
   */
  async prevPage() {
    if (this.paginationManager) {
      await this.paginationManager.prevPage();
    }
  }

  /**
   * Go to first page
   */
  async firstPage() {
    if (this.paginationManager) {
      await this.paginationManager.firstPage();
    }
  }

  /**
   * Go to last page
   */
  async lastPage() {
    if (this.paginationManager) {
      await this.paginationManager.lastPage();
    }
  }

  /**
   * Go to specific page
   */
  async goToPage(pageNumber) {
    if (this.paginationManager) {
      await this.paginationManager.goToPage(pageNumber);
    }
  }

  /**
   * Change page size
   */
  async changePageSize(pageSize) {
    if (this.paginationManager) {
      await this.paginationManager.changePageSize(pageSize);
    }
  }

  /**
   * Get pagination information
   */
  getPaginationInfo() {
    return this.paginationManager ? this.paginationManager.getInfo() : null;
  }

  /**
   * Enable/disable pagination
   */
  async setPaginationEnabled(enabled) {
    enabled = Boolean(enabled);
    if (isPlainObject(this.options.pagination)) {
      this.options.pagination.enabled = enabled;
    } else {
      this.options.pagination = { enabled };
    }

    if (this.paginationManager) {
      // Disabled pagination shows every row
      this.paginationManager.setEnabled(enabled);
      await this.refreshTable();
    } else if (enabled) {
      // Create pagination manager if it doesn't exist
      this.paginationManager = new PaginationManager(this, this.options.pagination);
      this.stateManager.updatePagination({ page: 1, pageSize: this.paginationManager.pageSize });
      await this.refreshTable();
    }
  }

  /**
   * Switch between client-side and server-side pagination
   */
  async setPaginationMode(mode, serverDataLoader = null) {
    if (this.paginationManager) {
      await this.paginationManager.setMode(mode, serverDataLoader);
    }
  }

  // ===== EVENT MANAGEMENT =====

  /**
   * Register event callback
   */
  on(event, callback) {
    this.eventManager.on(event, callback);
  }

  /**
   * Remove event callback
   */
  off(event, callback) {
    this.eventManager.off(event, callback);
  }

  /**
   * Clear event listeners
   */
  clearEvents(event) {
    this.eventManager.clear(event);
  }

  /**
   * Trigger event
   */
  trigger(event, data) {
    this.eventManager.trigger(event, data);
  }

  // ===== UTILITY METHODS =====

  /**
   * Get current filtered data
   */
  getData() {
    return this.dataManager.getData();
  }

  /**
   * Get original unfiltered data
   */
  getOriginalData() {
    return this.dataManager.originalData;
  }

  /**
   * Get table options
   */
  getOptions() {
    return this.options;
  }

  /**
   * Update table options
   */
  async setOptions(newOptions = {}) {
    // Merge nested groups, so setOptions({ search: { placeholder: 'x' } }) keeps the other search options
    this.options = mergeOptions(this.options, newOptions);

    // Managers keep their own copy of their option group
    const managerOptions = [
      ['pagination', this.paginationManager],
      ['sorting', this.sortingManager],
      ['filtering', this.filterManager],
      ['search', this.searchManager]
    ];
    managerOptions.forEach(([key, manager]) => {
      if (manager && isPlainObject(newOptions[key])) {
        manager.options = mergeOptions(manager.options, newOptions[key]);
      }
    });

    // Language and translations live in the localization module, not only in options
    if (isPlainObject(newOptions.translations)) {
      Object.keys(newOptions.translations).forEach(lang => {
        this.localization.addTranslations(lang, newOptions.translations[lang]);
      });
    }
    if (newOptions.language) {
      this.localization.setLanguage(newOptions.language);
      this.ensureLanguageTranslations(newOptions.language);
    }

    // Update selection options if provided
    if (newOptions.selection && this.selectionManager) {
      this.selectionManager.options = mergeOptions(this.selectionManager.options, newOptions.selection);
      
      // Re-initialize if enabled state changed
      if (newOptions.selection.enabled !== undefined) {
        if (newOptions.selection.enabled) {
          this.selectionManager.enable();
        } else {
          this.selectionManager.disable();
        }
      }
      
      // Update mode if provided
      if (newOptions.selection.mode) {
        this.selectionManager.setMode(newOptions.selection.mode);
      }
    }
    
    await this.refreshTable();
  }

  // ===== SELECTION API =====

  /**
   * Get selected row data
   * @returns {Array} Array of selected row data objects
   */
  getSelectedData() {
    return this.selectionManager ? this.selectionManager.getSelectedData() : [];
  }

  /**
   * Get selected row IDs
   * @returns {Array} Array of selected row IDs
   */
  getSelectedIds() {
    return this.selectionManager ? this.selectionManager.getSelectedIds() : [];
  }

  /**
   * Programmatically select rows by ID
   * @param {String|Array} rowIds - Single row ID or array of row IDs
   */
  selectRows(rowIds) {
    if (this.selectionManager) {
      this.selectionManager.selectRows(rowIds);
    }
  }

  /**
   * Programmatically deselect rows by ID
   * @param {String|Array} rowIds - Single row ID or array of row IDs
   */
  deselectRows(rowIds) {
    if (this.selectionManager) {
      this.selectionManager.deselectRows(rowIds);
    }
  }

  /**
   * Clear all selections
   */
  clearSelection() {
    if (this.selectionManager) {
      this.selectionManager.clearSelection();
    }
  }

  /**
   * Check if a row is selected
   * @param {String} rowId - Row ID to check
   * @returns {Boolean} True if row is selected
   */
  isRowSelected(rowId) {
    return this.selectionManager ? this.selectionManager.isRowSelected(rowId) : false;
  }

  /**
   * Get selection count
   * @returns {Number} Number of selected rows
   */
  getSelectionCount() {
    return this.selectionManager ? this.selectionManager.getSelectionCount() : 0;
  }

  /**
   * Enable selection
   */
  enableSelection() {
    if (this.selectionManager) {
      this.selectionManager.enable();
      this._syncSelectionOptions();
    }
  }

  /**
   * Disable selection
   */
  disableSelection() {
    if (this.selectionManager) {
      this.selectionManager.disable();
      this._syncSelectionOptions();
    }
  }

  /**
   * Set selection mode
   * @param {String} mode - 'single' or 'multi'
   */
  setSelectionMode(mode) {
    if (this.selectionManager) {
      this.selectionManager.setMode(mode);
      this._syncSelectionOptions();
    }
  }

  /**
   * The selection manager keeps its own copy of the selection options:
   * show its current state in getOptions() too
   * @private
   */
  _syncSelectionOptions() {
    const { enabled, mode } = this.selectionManager.options;
    this.options.selection = { ...(isPlainObject(this.options.selection) ? this.options.selection : {}), enabled, mode };
  }

  /**
   * Select all rows (currently visible/filtered rows)
   * This will select all rows that are currently visible based on applied filters and search
   * @returns {Number} Number of rows selected
   */
  selectAllRows() {
    if (!this.selectionManager || !this.selectionManager.options.enabled) {
      console.warn('TablixJS: Selection is not enabled. Set selection.enabled to true in options.');
      return 0;
    }

    if (this.selectionManager.options.mode !== 'multi') {
      console.warn('TablixJS: selectAllRows() needs selection.mode "multi".');
      return 0;
    }

    // Get currently visible/filtered data
    const allData = this.getData();

    if (allData.length === 0) {
      console.warn('TablixJS: No rows available to select.');
      return 0;
    }

    // Extract all IDs the same way the selection manager does (dataIdKey, or a row hash without it)
    const allIds = allData.map(row => this.selectionManager.getRowId(row));

    // Select all rows
    this.selectionManager.selectRows(allIds);

    // Trigger custom event for select all action
    this.eventManager.trigger('selectAll', { 
      selectedIds: allIds, 
      selectedData: allData,
      count: allData.length 
    });

    return allData.length;
  }

  // ===== LOCALIZATION API =====

  /**
   * Get localized string by key
   * @param {string} key - Translation key (e.g., 'pagination.next')
   * @param {Object} params - Parameters to substitute in the translation
   * @returns {string} Localized string
   */
  t(key, params = {}) {
    return this.localization.t(key, params);
  }

  /**
   * Set the current language
   * @param {string} language - Language code (e.g., 'en', 'fr', 'es')
   */
  setLanguage(language) {
    // Close any open filter dropdowns before changing language
    if (this.filterUI && this.filterUI.activeDropdown) {
      this.filterUI.closeAllDropdowns();
    }
    
    this.localization.setLanguage(language);
    this.options.language = language;
    
    // Ensure language translations are available
    this.ensureLanguageTranslations(language);

    // Re-render table to apply new translations (no new server request)
    return this._rerender();
  }

  /**
   * Render the current rows again, e.g. after a language change.
   * In server mode the rows already loaded are reused, so no request is sent.
   * @private
   * @returns {Promise<void>}
   */
  _rerender() {
    if (this._destroyed) {
      return Promise.resolve();
    }

    if (this._isServerMode()) {
      // Before the first load finishes there is nothing to re-render:
      // init() renders with the current language when the data arrives
      if (this.stateManager.isReady()) {
        this.renderer.renderTable(this.dataManager.getData());
      }
      return Promise.resolve();
    }

    return this.refreshTable();
  }

  /**
   * Ensure language translations are loaded
   * @private
   * @param {string} language - Language code
   */
  ensureLanguageTranslations(language) {
    // If translations are already available, no need to reload
    if (this.localization.hasLanguage(language)) {
      return;
    }
    
    // Auto-load translations for common languages
    const languageLoaders = {
      'fr': () => frenchTranslations,
      'es': () => spanishTranslations,
      'sr': () => serbianTranslations
    };
    
    if (languageLoaders[language]) {
      try {
        const translations = languageLoaders[language]();
        this.localization.addTranslations(language, translations);
      } catch (error) {
        console.warn(`TablixJS: Failed to auto-load ${language} translations:`, error);
      }
    }
  }

  /**
   * Add translations for a specific language
   * @param {string} language - Language code
   * @param {Object} translations - Translations object
   */
  addTranslations(language, translations) {
    this.localization.addTranslations(language, translations);
    // If we just added translations for the current language, re-render
    if (typeof language === 'string' &&
        language.toLowerCase().trim() === this.localization.getCurrentLanguage()) {
      this._rerender();
    }
  }

  /**
   * Add a complete language pack (convenience method for developers)
   * This method helps developers add a new language with all required translations
   * @param {string} language - Language code (e.g., 'de', 'it', 'pt')
   * @param {Object} translations - Complete translations object
   * @param {boolean} setAsCurrent - Whether to immediately set this as the current language
   */
  addLanguagePack(language, translations, setAsCurrent = false) {
    // Add the translations
    this.addTranslations(language, translations);
    
    // Optionally set as current language
    if (setAsCurrent) {
      this.setLanguage(language);
    }
  }

  /**
   * Get current language
   * @returns {string} Current language code
   */
  getCurrentLanguage() {
    return this.localization.getCurrentLanguage();
  }

  /**
   * Get available languages
   * @returns {Array<string>} Array of available language codes
   */
  getAvailableLanguages() {
    return this.localization.getAvailableLanguages();
  }

  /**
   * Check if a language is available
   * @param {string} language - Language code to check
   * @returns {boolean} True if language is available
   */
  hasLanguage(language) {
    return this.localization.hasLanguage(language);
  }

  /**
   * Format number using current locale
   * @param {number} number - Number to format
   * @param {Object} options - Formatting options
   * @returns {string} Formatted number
   */
  formatNumber(number, options = {}) {
    return this.localization.formatNumber(number, options);
  }

  /**
   * Format date using current locale
   * @param {Date|string|number} date - Date to format
   * @param {Object} options - Formatting options
   * @returns {string} Formatted date
   */
  formatDate(date, options = {}) {
    return this.localization.formatDate(date, options);
  }

  /**
   * Destroy the table and clean up all resources.
   * Safe to call more than once.
   */
  destroy() {
    if (this._destroyed) {
      return;
    }
    this._destroyed = true;

    // Destroy managers (the filter UI holds a document-level click listener)
    const managers = [
      this.filterUI,
      this.virtualScrollManager,
      this.selectionManager,
      this.searchManager,
      this.filterManager,
      this.sortingManager,
      this.paginationManager
    ];
    managers.forEach(manager => {
      if (manager && typeof manager.destroy === 'function') {
        manager.destroy();
      }
    });

    // Drop every registered event listener, including the ones added by managers
    if (this.eventManager) {
      this.eventManager.clear();
    }

    // Clear container
    if (this.container) {
      this.container.innerHTML = '';
    }

    // Clear references
    this.filterUI = null;
    this.virtualScrollManager = null;
    this.selectionManager = null;
    this.searchManager = null;
    this.filterManager = null;
    this.sortingManager = null;
    this.paginationManager = null;
    this.dataManager = null;
    this.renderer = null;
    this.eventManager = null;
  }
}