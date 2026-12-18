/**
 * PaginationManager handles both client-side and server-side pagination
 * 
 * Features:
 * - Client-side: slices filtered data locally
 * - Server-side: calls async data loader with pagination params
 * - Consistent API regardless of pagination mode
 * - Event emission for page changes
 * - Customizable pagination controls
 */
export default class PaginationManager {
  constructor(table, options = {}) {
    this.table = table;
    this.options = {
      pageSize: 10,
      mode: 'client', // 'client' or 'server'
      showPageNumbers: true,
      maxPageNumbers: 5,
      showFirstLast: true,
      showPrevNext: true,
      showPageSizes: false,
      pageSizeOptions: [10, 25, 50, 100],
      serverDataLoader: null, // async function for server-side pagination
      ...options
    };

    // Pagination state
    this.currentPage = 1;
    this.totalPages = 1;
    this.totalRows = 0;
    this.pageSize = this.options.pageSize;
    this.isLoading = false;

    // Event bindings
    this.init();
  }

  init() {
    this.updatePaginationInfo();
  }

  /**
   * Whether the rows are paged in the browser. When the table loads from the server
   * (pagination, sorting or filtering in server mode), the server sends one page at a time
   * and its totalRows counts the rows.
   * @returns {boolean}
   */
  isClientMode() {
    const serverTable = !!(this.table && typeof this.table._isServerMode === 'function' && this.table._isServerMode());
    return this.options.mode === 'client' && !serverTable;
  }

  /**
   * Update pagination information based on current data
   */
  updatePaginationInfo(totalRows = null) {
    if (this.isClientMode()) {
      // For client-side pagination, calculate from filtered data
      this.totalRows = this.table.dataManager.filteredData.length;
    } else {
      // For server-side pagination, total rows should be provided (0 is a valid total)
      if (totalRows !== null && totalRows !== undefined) {
        this.totalRows = totalRows;
      }
    }

    this.totalPages = Math.ceil(this.totalRows / this.pageSize) || 1;
    
    // Ensure current page is within bounds
    if (this.currentPage > this.totalPages) {
      this.currentPage = this.totalPages;
    }
    if (this.currentPage < 1) {
      this.currentPage = 1;
    }
  }

  /**
   * Get current page data
   * For client-side: slice the filtered data
   * For server-side: return cached data or trigger load
   */
  async getPageData() {
    if (this.isClientMode()) {
      return this.getClientPageData();
    } else {
      return await this.getServerPageData();
    }
  }

  /**
   * Get page data for client-side pagination
   */
  getClientPageData() {
    // Pagination turned off: every row is on the one page
    if (!this.isEnabled()) {
      return this.table.dataManager.filteredData;
    }

    const start = (this.currentPage - 1) * this.pageSize;
    const end = start + this.pageSize;
    return this.table.dataManager.filteredData.slice(start, end);
  }

  /**
   * Get current page data synchronously (for selection and other features)
   * Returns the data that is currently displayed on the page
   */
  getCurrentPageData() {
    if (this.isClientMode()) {
      return this.getClientPageData();
    } else {
      // For server-side pagination, return the currently cached data
      // This assumes the data has already been loaded by a previous getPageData call
      return this.table.dataManager.getData();
    }
  }

  /**
   * Get page data for server-side pagination
   * Now delegates to unified server loading
   */
  async getServerPageData() {
    // Server-side pagination is now handled by the unified _loadServerData method
    // Just return the current data from DataManager
    // The actual loading happens in refreshTable() -> _loadServerData()
    return this.table.dataManager.getData();
  }

  /**
   * Navigate to specific page
   */
  async goToPage(pageNumber) {
    // With pagination turned off there is only one page
    if (!this.isEnabled()) {
      return;
    }

    const targetPage = Math.max(1, Math.min(pageNumber, this.totalPages));
    
    if (targetPage === this.currentPage) {
      return;
    }

    const oldPage = this.currentPage;
    this.currentPage = targetPage;

    // Update state manager
    if (this.table.stateManager) {
      this.table.stateManager.updatePagination({ page: targetPage });
    }

    this.table.eventManager.trigger('beforePageChange', {
      oldPage,
      newPage: this.currentPage,
      pageSize: this.pageSize
    });

    try {
      await this.table.refreshTable();
      
      this.table.eventManager.trigger('afterPageChange', {
        oldPage,
        newPage: this.currentPage,
        pageSize: this.pageSize
      });
    } catch (error) {
      // Revert page change on error
      this.currentPage = oldPage;
      if (this.table.stateManager) {
        this.table.stateManager.updatePagination({ page: oldPage });
      }
      throw error;
    }
  }

  /**
   * Go to next page
   */
  async nextPage() {
    if (this.currentPage < this.totalPages) {
      await this.goToPage(this.currentPage + 1);
    }
  }

  /**
   * Go to previous page
   */
  async prevPage() {
    if (this.currentPage > 1) {
      await this.goToPage(this.currentPage - 1);
    }
  }

  /**
   * Go to first page
   */
  async firstPage() {
    await this.goToPage(1);
  }

  /**
   * Go to last page
   */
  async lastPage() {
    await this.goToPage(this.totalPages);
  }

  /**
   * Change page size
   */
  async changePageSize(newPageSize) {
    newPageSize = Number(newPageSize);
    if (!Number.isInteger(newPageSize) || newPageSize < 1) {
      console.warn(`TablixJS: invalid page size "${newPageSize}"`);
      return;
    }

    if (newPageSize === this.pageSize) {
      return;
    }

    const oldPageSize = this.pageSize;
    const oldPage = this.currentPage;

    // Try to maintain current position in the dataset
    const currentRow = (oldPage - 1) * oldPageSize;
    const newPage = Math.floor(currentRow / newPageSize) + 1;

    this.table.eventManager.trigger('beforePageSizeChange', {
      oldPageSize,
      newPageSize,
      oldPage,
      newPage
    });

    this.pageSize = newPageSize;
    this.currentPage = newPage;
    this.updatePaginationInfo();

    // Update state manager
    if (this.table.stateManager) {
      this.table.stateManager.updatePagination({
        pageSize: newPageSize,
        page: this.currentPage
      });
    }

    try {
      await this.table.refreshTable();
    } catch (error) {
      // Loading failed (server mode): keep showing the old page size and page
      this.pageSize = oldPageSize;
      this.currentPage = oldPage;
      this.updatePaginationInfo();
      if (this.table.stateManager) {
        this.table.stateManager.updatePagination({ pageSize: oldPageSize, page: oldPage });
      }
      throw error;
    }

    this.table.eventManager.trigger('afterPageSizeChange', {
      oldPageSize,
      newPageSize: this.pageSize,
      page: this.currentPage
    });
  }

  /**
   * Go back to the first page and recount the pages, without rendering
   * (the caller renders once when its whole change is done)
   */
  resetPage() {
    this.currentPage = 1;
    this.updatePaginationInfo();

    // Update state manager
    if (this.table.stateManager) {
      this.table.stateManager.updatePagination({ page: 1 });
    }
  }

  /**
   * Reset pagination to first page and render
   */
  async resetToFirstPage() {
    this.resetPage();
    await this.table.refreshTable();
  }

  /**
   * Get pagination state info
   */
  getInfo() {
    const start = this.totalRows === 0 ? 0 : (this.currentPage - 1) * this.pageSize + 1;
    const end = Math.min(this.currentPage * this.pageSize, this.totalRows);

    return {
      currentPage: this.currentPage,
      totalPages: this.totalPages,
      pageSize: this.pageSize,
      totalRows: this.totalRows,
      startRow: start,
      endRow: end,
      hasNextPage: this.currentPage < this.totalPages,
      hasPrevPage: this.currentPage > 1,
      isLoading: this.isLoading
    };
  }

  /**
   * Get page numbers to display in pagination controls
   */
  getPageNumbers() {
    const maxPages = this.options.maxPageNumbers;
    const pages = [];

    if (this.totalPages <= maxPages) {
      // Show all pages
      for (let i = 1; i <= this.totalPages; i++) {
        pages.push(i);
      }
    } else {
      // Show truncated page numbers
      const half = Math.floor(maxPages / 2);
      let start = Math.max(1, this.currentPage - half);
      let end = Math.min(this.totalPages, start + maxPages - 1);

      // Adjust if we're near the end
      if (end - start + 1 < maxPages) {
        start = Math.max(1, end - maxPages + 1);
      }

      for (let i = start; i <= end; i++) {
        pages.push(i);
      }

      // Add ellipsis indicators
      if (start > 1) {
        if (start > 2) pages.unshift('...');
        pages.unshift(1);
      }
      if (end < this.totalPages) {
        if (end < this.totalPages - 1) pages.push('...');
        pages.push(this.totalPages);
      }
    }

    return pages;
  }

  /**
   * Check whether rows are split into pages.
   * Not with virtual scrolling (client mode): it shows all rows in one scrolling list.
   */
  isEnabled() {
    if (this.options.enabled === false) {
      return false;
    }
    return !(this.table && typeof this.table._isVirtualScrolling === 'function' &&
      this.table._isVirtualScrolling());
  }

  /**
   * Enable/disable pagination.
   * Disabled pagination shows every row; the caller re-renders the table.
   */
  setEnabled(enabled) {
    this.options.enabled = enabled;
    // Back to page 1, so row numbering starts at the first row in both states
    this.resetPage();
    this.table.renderer.renderPagination();
  }

  /**
   * Switch between client and server mode
   */
  async setMode(mode, serverDataLoader = null) {
    if (mode !== 'client' && mode !== 'server') {
      throw new Error(`TablixJS: pagination mode must be "client" or "server", got "${mode}"`);
    }

    if (mode === this.options.mode) {
      return;
    }

    const loader = serverDataLoader || this.options.serverDataLoader;
    if (mode === 'server' && typeof loader !== 'function') {
      throw new Error('TablixJS: server pagination needs a serverDataLoader function');
    }

    this.options.mode = mode;
    if (mode === 'server') {
      this.options.serverDataLoader = loader;
    } else {
      // Client mode counts the rows it has; the server total no longer applies
      this.table.dataManager.serverTotalRows = null;
    }

    // The table reads the mode and loader from its own options to decide where rows come from
    const tableOptions = this.table.options.pagination;
    if (tableOptions && typeof tableOptions === 'object') {
      tableOptions.mode = mode;
      if (mode === 'server') {
        tableOptions.serverDataLoader = loader;
      }
    }

    // Back to page 1 and render once: client mode rebuilds the rows it has,
    // server mode loads the first page
    await this.table._applyDataState();
  }
}
