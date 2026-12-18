export default class DataManager {
  constructor(table, data = []) {
    this.table = table;
    this.originalData = data;   // full data set, never reordered
    this.filteredData = [...data];  // client mode: rows after filters, search and sort; server mode: the loaded page
    this.currentFilters = {};   // simple filters set with table.filter(criteria) (legacy)
    this.currentSorts = [];     // legacy sort, used only when the sorting module is off
    this.serverTotalRows = null; // for server-side pagination
  }

  getData() {
    return this.filteredData;
  }

  /**
   * Replace the full data set. Active filters, search and sort apply to the new rows.
   */
  setData(data) {
    this.originalData = data;
    this.recompute();

    // Update pagination info after data change
    if (this.table.paginationManager) {
      this.table.paginationManager.updatePaginationInfo();
    }
  }

  /**
   * Set data from server (for server-side operations)
   */
  setServerData(data, totalRows = null) {
    this.originalData = data;
    this.filteredData = [...data];
    this.serverTotalRows = totalRows;

    // Update pagination info after data change
    if (this.table.paginationManager) {
      this.table.paginationManager.updatePaginationInfo(totalRows);
    }
  }

  /**
   * Get total rows (for server-side pagination)
   */
  getTotalRows() {
    return this.serverTotalRows !== null ? this.serverTotalRows : this.originalData.length;
  }

  /**
   * Client mode: rebuild filteredData from originalData in one pass:
   * simple filters → column filters → global search → sort.
   * Every step starts from the result of the previous one, so filters, search and sort
   * always work together, and clearing the sort brings back the original order.
   * @returns {Array} The new filteredData
   */
  recompute() {
    const { filterManager, searchManager, sortingManager } = this.table;

    let rows = this._applySimpleFilters(this.originalData);
    if (filterManager) {
      rows = filterManager.filterRows(rows);
    }
    if (searchManager) {
      rows = searchManager.filterRows(rows);
    }

    // Sorting works in place: never sort the original array itself
    if (rows === this.originalData) {
      rows = rows.slice();
    }
    if (sortingManager) {
      rows = sortingManager.sortRows(rows);
    } else if (this.currentSorts.length > 0) {
      rows = this._sortLegacy(rows, this.currentSorts);
    }

    this.filteredData = rows;
    return rows;
  }

  /**
   * Set simple filters (legacy format: { column: 'text' }) and rebuild the rows
   */
  applyFilter(criteria) {
    this.currentFilters = criteria || {};
    this.recompute();
  }

  /**
   * Replace the rows after filtering (kept for backward compatibility)
   * @param {Array} filteredData - Rows to show
   */
  setFilteredData(filteredData) {
    this.filteredData = filteredData;

    // Go back to the first page; the caller renders
    if (this.table.paginationManager) {
      this.table.paginationManager.resetPage();
    }
  }

  /**
   * Set the legacy sort (used only when the sorting module is off) and rebuild the rows
   */
  applySorting(sorts) {
    this.currentSorts = sorts || [];
    this.recompute();
  }

  clearFilters() {
    this.currentFilters = {};
    this.recompute();
  }

  clearSorting() {
    this.currentSorts = [];
    this.recompute();
  }

  /**
   * Keep rows whose value contains the text, for every simple filter
   * @private
   */
  _applySimpleFilters(rows) {
    const entries = Object.entries(this.currentFilters || {});
    if (entries.length === 0) {
      return rows;
    }

    return rows.filter(item => {
      return entries.every(([key, value]) => {
        const itemValue = (item[key] + '').toLowerCase();
        const searchValue = (value + '').toLowerCase();
        return itemValue.includes(searchValue);
      });
    });
  }

  /**
   * Basic multi-column sort, in place
   * @private
   */
  _sortLegacy(rows, sorts) {
    return rows.sort((a, b) => {
      for (const sort of sorts) {
        const { column, direction } = sort;
        const aVal = a[column];
        const bVal = b[column];

        let comparison = 0;
        if (aVal < bVal) comparison = -1;
        else if (aVal > bVal) comparison = 1;

        if (comparison !== 0) {
          return direction === 'desc' ? -comparison : comparison;
        }
      }
      return 0;
    });
  }

  // Legacy method for backward compatibility
  getPageData(page = 1) {
    const pageSize = this.table.paginationManager ?
      this.table.paginationManager.pageSize : 10;
    const start = (page - 1) * pageSize;
    return this.filteredData.slice(start, start + pageSize);
  }
}
