/**
 * SearchManager - Global search functionality for TablixJS
 * Provides real-time search across all table columns
 */
export default class SearchManager {
  constructor(table, options = {}) {
    this.table = table;
    this.options = {
      enabled: true,
      placeholder: 'Search...',
      searchDelay: 300, // Debounce delay in milliseconds
      caseSensitive: false,
      searchColumns: [], // Empty array means search all columns
      minLength: 1, // Minimum characters before search starts (changed from 0 to 1)
      ...options
    };

    // Ensure placeholder is never undefined to prevent "undefined" from showing in UI
    if (!this.options.placeholder) {
      this.options.placeholder = 'Search...';
    }

    // Current search state
    this.currentSearchTerm = '';
    this.searchTimeout = null;

    // Bind methods to preserve context
    this.handleSearchInput = this.handleSearchInput.bind(this);
    this.handleSearchClear = this.handleSearchClear.bind(this);
  }

  /**
   * Full data set the search runs on (kept for backward compatibility)
   */
  get originalData() {
    return this.table.dataManager ? this.table.dataManager.originalData : [];
  }

  /**
   * Initialize search functionality.
   * New data from loadData() needs nothing here: DataManager applies the active search to it.
   */
  init() {}

  /**
   * Bind search events to UI elements
   */
  bindEvents() {
    // Controls at the top and the bottom each have a search input and clear button
    this._searchInputs().forEach(searchInput => {
      // Ensure input value matches current search term
      if (this.currentSearchTerm && searchInput.value !== this.currentSearchTerm) {
        searchInput.value = this.currentSearchTerm;
      }

      searchInput.addEventListener('input', this.handleSearchInput);
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          this.clearSearch().catch(error => console.error('TablixJS: clearing the search failed:', error));
        }
      });
    });

    this._clearButtons().forEach(searchClear => {
      searchClear.addEventListener('click', this.handleSearchClear);
    });

    // Update clear button visibility
    this.updateClearButtonVisibility();
  }

  /**
   * The table's search inputs
   * @private
   * @returns {HTMLInputElement[]}
   */
  _searchInputs() {
    return this.table.container ? Array.from(this.table.container.querySelectorAll('.tablix-search-input')) : [];
  }

  /**
   * The table's search clear buttons
   * @private
   * @returns {HTMLElement[]}
   */
  _clearButtons() {
    return this.table.container ? Array.from(this.table.container.querySelectorAll('.tablix-search-clear')) : [];
  }

  /**
   * Handle search input with debouncing
   * @param {Event} event - Input event
   */
  handleSearchInput(event) {
    const searchTerm = event.target.value;

    // The other search input (controls at the top and the bottom) shows the same text
    this._searchInputs().forEach(input => {
      if (input !== event.target) {
        input.value = searchTerm;
      }
    });

    // Clear existing timeout
    if (this.searchTimeout) {
      clearTimeout(this.searchTimeout);
    }

    // Debounce search based on configurable delay
    this.searchTimeout = setTimeout(() => {
      // Nobody awaits a search started by typing: report a failed server load here
      this.performSearch(searchTerm).catch(error => {
        console.error('TablixJS: search failed:', error);
      });
    }, this.options.searchDelay);
  }

  /**
   * Handle search clear button
   * @param {Event} event - Click event
   */
  handleSearchClear(event) {
    event.preventDefault();
    this.clearSearch().catch(error => console.error('TablixJS: clearing the search failed:', error));
  }

  /**
   * Perform the actual search
   * @param {string} searchTerm - Search term
   */
  async performSearch(searchTerm) {
    const previousTerm = this.currentSearchTerm;
    
    // Capture focus state before performing search (which input, for top and bottom controls)
    const focusedIndex = this._searchInputs().indexOf(document.activeElement);
    const hadFocus = focusedIndex >= 0;
    const cursorPosition = hadFocus ? document.activeElement.selectionStart || 0 : 0;
    
    // Trigger beforeSearch event with more detailed information
    const beforeSearchData = { 
      searchTerm, 
      previousTerm,
      minLength: this.options.minLength,
      searchDelay: this.options.searchDelay,
      willSearch: searchTerm.length >= this.options.minLength
    };
    
    this.table.eventManager.trigger('beforeSearch', beforeSearchData);

    this.currentSearchTerm = searchTerm;

    // Update state manager with search term
    if (this.table.stateManager) {
      this.table.stateManager.updateSearch(searchTerm);
      // Reset to first page when search changes
      this.table.stateManager.resetPage();
    }

    // Back to page 1 and render once: client mode rebuilds the rows locally
    // (column filters, this search, sort); server mode sends one request with the search term
    await this.table._applyDataState();

    if (this.table._destroyed) {
      return;
    }

    // Restore focus after table refresh if it had focus before
    if (hadFocus) {
      requestAnimationFrame(() => {
        const newSearchInput = this._searchInputs()[focusedIndex];
        if (newSearchInput) {
          newSearchInput.focus();
          if (cursorPosition > 0 && cursorPosition <= newSearchInput.value.length) {
            newSearchInput.setSelectionRange(cursorPosition, cursorPosition);
          }
        }
      });
    }

    // Trigger afterSearch event with detailed results
    const afterSearchData = {
      searchTerm,
      previousTerm,
      resultsCount: this.table.dataManager.filteredData.length,
      totalCount: this.originalData.length,
      isActive: this.isSearchActive(),
      searchPerformed: searchTerm.length >= this.options.minLength
    };
    
    this.table.eventManager.trigger('afterSearch', afterSearchData);

    // Update search clear button visibility
    this.updateClearButtonVisibility();
  }

  /**
   * Keep the rows that match the current search term
   * @param {Array} rows - Rows to search (not changed)
   * @returns {Array} The same array when no search is active, otherwise a new one
   */
  filterRows(rows) {
    if (!this.isSearchActive()) {
      return rows;
    }
    return this.filterData(this.currentSearchTerm, rows);
  }

  /**
   * Filter data based on search term
   * @param {string} searchTerm - Search term
   * @param {Array} [rows] - Rows to search, the full data set by default
   * @returns {Array} Filtered data
   */
  filterData(searchTerm, rows = this.originalData) {
    if (!searchTerm || searchTerm.trim() === '') {
      return [...rows];
    }

    const term = this.options.caseSensitive ? searchTerm : searchTerm.toLowerCase();
    const columns = this.getSearchableColumns();

    return rows.filter(row => {
      return columns.some(columnName => {
        const cellValue = row[columnName];
        if (cellValue === null || cellValue === undefined) {
          return false;
        }

        // Skip complex objects (not primitive values or Dates) in search
        if (typeof cellValue === 'object' && !(cellValue instanceof Date)) {
          return false;
        }

        const stringValue = this.options.caseSensitive ? 
          String(cellValue) : 
          String(cellValue).toLowerCase();

        return stringValue.includes(term);
      });
    });
  }

  /**
   * Get columns to search in
   * @returns {Array} Array of column names
   */
  getSearchableColumns() {
    // If specific columns are configured, use those
    if (this.options.searchColumns && this.options.searchColumns.length > 0) {
      return this.options.searchColumns;
    }

    // Otherwise, search all available columns
    const columns = this.table.columnManager ? 
      this.table.columnManager.getColumns() : 
      (this.table.options.columns || []);

    return columns.map(col => col.name || col.key).filter(name => name);
  }

  /**
   * Clear search
   */
  async clearSearch() {
    // Clear search input using the helper method
    this.updateInputValue('');

    // Clear search timeout
    if (this.searchTimeout) {
      clearTimeout(this.searchTimeout);
      this.searchTimeout = null;
    }

    // Perform empty search to reset data
    await this.performSearch('');
  }

  /**
   * Update clear button visibility
   */
  updateClearButtonVisibility() {
    this._clearButtons().forEach(searchClear => {
      searchClear.style.display = this.currentSearchTerm ? 'block' : 'none';
    });
  }

  /**
   * Update input value without triggering search
   * @param {string} value - Value to set
   */
  updateInputValue(value) {
    this._searchInputs().forEach(searchInput => {
      if (searchInput.value !== value) {
        searchInput.value = value;
      }
    });
  }

  /**
   * Set search term programmatically
   * @param {string} searchTerm - Search term
   */
  async setSearchTerm(searchTerm) {
    // Update input value
    this.updateInputValue(searchTerm);
    
    // Clear any pending search timeout
    if (this.searchTimeout) {
      clearTimeout(this.searchTimeout);
      this.searchTimeout = null;
    }
    
    // Perform search immediately
    await this.performSearch(searchTerm);
  }

  /**
   * Get current search term
   * @returns {string} Current search term
   */
  getSearchTerm() {
    return this.currentSearchTerm;
  }

  /**
   * Check if search is active
   * @returns {boolean} Whether search is active
   */
  isSearchActive() {
    return this.currentSearchTerm && this.currentSearchTerm.length >= this.options.minLength;
  }

  /**
   * Get search results count
   * @returns {Object} Search results information
   */
  getSearchInfo() {
    return {
      searchTerm: this.currentSearchTerm,
      resultsCount: this.table.dataManager.filteredData.length,
      totalCount: this.originalData.length,
      isActive: this.isSearchActive()
    };
  }

  /**
   * Configure search options
   * @param {Object} newOptions - New options to merge
   */
  configure(newOptions) {
    const oldOptions = { ...this.options };
    this.options = { ...this.options, ...newOptions };
    
    // Ensure placeholder is never undefined
    if (!this.options.placeholder) {
      this.options.placeholder = 'Search...';
    }
    
    // Update placeholder if it changed
    if (newOptions.placeholder && newOptions.placeholder !== oldOptions.placeholder) {
      this._searchInputs().forEach(searchInput => {
        searchInput.placeholder = this.options.placeholder;
        searchInput.setAttribute('aria-label', this.options.placeholder);
      });
    }
    
    // If minLength changed and we have an active search, re-evaluate
    if (newOptions.minLength !== undefined && this.currentSearchTerm) {
      this.performSearch(this.currentSearchTerm);
    }
  }

  /**
   * Get current search configuration
   * @returns {Object} Current search options
   */
  getConfiguration() {
    return { ...this.options };
  }

  /**
   * Destroy search manager and clean up
   */
  destroy() {
    if (this.searchTimeout) {
      clearTimeout(this.searchTimeout);
    }

    this._searchInputs().forEach(searchInput => {
      searchInput.removeEventListener('input', this.handleSearchInput);
    });

    this._clearButtons().forEach(searchClear => {
      searchClear.removeEventListener('click', this.handleSearchClear);
    });
  }
}
