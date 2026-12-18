declare module 'tablixjs' {
  export interface TableOptions {
    data?: any[];
    columns?: ColumnDefinition[];
    /** Nested groups are merged with their defaults: { pagination: { pageSize: 25 } } keeps the other pagination options */
    pagination?: PaginationOptions;
    sorting?: SortingOptions;
    filtering?: FilteringOptions;
    controls?: ControlsOptions;
    search?: SearchOptions;
    selection?: SelectionOptions;
    virtualScroll?: VirtualScrollOptions;
    /** Language code, e.g. 'en', 'fr', 'es', 'sr' */
    language?: string;
    /** Extra or changed translations per language code */
    translations?: Record<string, Record<string, string>>;
    /** Log virtual scrolling measurements to the console */
    debug?: boolean;
  }

  export interface ColumnDefinition {
    /** Field of the row object shown in this column */
    name: string;
    title?: string;
    /** Column width: a number (px), a CSS length ('120px', '20%', '10rem') or 'fit-content' to shrink the column to its content */
    width?: number | 'fit-content' | (string & {});
    /** Minimum column width: a number (px) or a CSS length */
    minWidth?: number | string;
    /** Maximum column width: a number (px) or a CSS length */
    maxWidth?: number | string;
    /** Built-in formatting of the value */
    format?: 'text' | 'date' | 'currency' | 'number' | 'percent';
    /** Locale for format, e.g. 'en-US' or 'sr-Latn-RS' */
    locale?: string;
    /** Intl options for format */
    formatOptions?: Intl.NumberFormatOptions | Intl.DateTimeFormatOptions;
    /** Currency code for format: 'currency', e.g. 'EUR' */
    currency?: string;
    /** Custom cell content. The returned string is inserted as HTML: escape values you did not write yourself. */
    renderer?: (value: any, row: any, formattedValue: any) => string;
    /** false turns sorting off for this column */
    sortable?: boolean;
    sortType?: 'auto' | 'string' | 'number' | 'date' | (string & {});
    sortFunction?: (a: any, b: any) => number;
  }

  export interface ServerSort {
    column?: string;
    direction?: 'asc' | 'desc';
  }

  /** What a server loader receives: the whole table state in one request */
  export interface ServerParams {
    page: number;
    pageSize: number;
    /** {} when there is no sort */
    sort: ServerSort;
    filters: Record<string, FilterConfig>;
    search: string;
  }

  /** What a server loader returns */
  export interface ServerResult {
    data: any[];
    /** Rows on the server for the current filters and search (0 is valid) */
    totalRows: number;
  }

  /**
   * Loads one page from the server. Every loader gets the full params, so any of them can answer
   * any request. The table uses serverFilterLoader while a filter is active, serverSortLoader while
   * a sort is active, otherwise serverDataLoader, and without that whichever loader is set.
   */
  export type ServerLoader = (params: ServerParams) => Promise<ServerResult>;

  export interface PaginationOptions {
    enabled?: boolean;
    pageSize?: number;
    mode?: 'client' | 'server';
    showPageNumbers?: boolean;
    maxPageNumbers?: number;
    showFirstLast?: boolean;
    showPrevNext?: boolean;
    showPageSizes?: boolean;
    pageSizeOptions?: number[];
    serverDataLoader?: ServerLoader | null;
  }

  export interface SortingOptions {
    enabled?: boolean;
    mode?: 'client' | 'server';
    serverSortLoader?: ServerLoader | null;
    defaultSortType?: 'auto' | 'string' | 'number' | 'date';
    caseSensitive?: boolean;
    nullsFirst?: boolean;
  }

  export interface FilteringOptions {
    enabled?: boolean;
    mode?: 'client' | 'server';
    serverFilterLoader?: ServerLoader | null;
    debounceDelay?: number;
    showBadges?: boolean;
    showTooltips?: boolean;
  }

  export interface ControlsOptions {
    enabled?: boolean;
    search?: boolean;
    pagination?: boolean;
    pageSize?: boolean;
    refresh?: boolean;
    /** CSV button: exports every row that passes the filters and search */
    export?: boolean;
    position?: 'top' | 'bottom' | 'both';
  }

  export interface SearchOptions {
    enabled?: boolean;
    placeholder?: string | null;
    searchDelay?: number;
    minLength?: number;
    caseSensitive?: boolean;
  }

  export interface SelectionOptions {
    enabled?: boolean;
    mode?: 'single' | 'multi';
    /** Row field used as the stable row id (ids are compared as strings) */
    dataIdKey?: string;
  }

  /** In client mode virtual scrolling shows every row in one scrolling list: pagination options are ignored */
  export interface VirtualScrollOptions {
    enabled?: boolean;
    buffer?: number;
    rowHeight?: number | null;
    containerHeight?: number;
  }

  export interface PaginationInfo {
    currentPage: number;
    totalPages: number;
    pageSize: number;
    totalRows: number;
    /** 1-based number of the first row on the page (0 when there are no rows) */
    startRow: number;
    endRow: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
    isLoading: boolean;
  }

  export interface SortState {
    sort: { column: string; direction: 'asc' | 'desc' } | null;
    mode: 'client' | 'server';
  }

  export interface SearchInfo {
    searchTerm: string;
    resultsCount: number;
    totalCount: number;
    isActive: boolean;
  }

  export interface FilterConfig {
    type: 'value' | 'condition';
    values?: any[];
    conditions?: FilterCondition[];
  }

  export interface ColumnFilterState {
    type: 'value' | 'condition';
    config: FilterConfig;
    isActive: boolean;
  }

  export interface FilterCondition {
    /** Built in: 'none', 'isEmpty', 'isNotEmpty', 'equals', 'notEquals', 'beginsWith', 'endsWith', 'contains', 'notContains'; or one added with filterManager.registerOperator() */
    operator: string;
    value?: any;
  }

  export type TablixEventName =
    | 'beforeLoad' | 'afterLoad' | 'loadError'
    | 'beforeServerLoad' | 'afterServerLoad' | 'serverLoadError'
    | 'beforeRefresh' | 'afterRefresh' | 'afterRender'
    | 'beforeFilter' | 'afterFilter'
    | 'beforeSearch' | 'afterSearch'
    | 'beforeSort' | 'afterSort'
    | 'beforePageChange' | 'afterPageChange'
    | 'beforePageSizeChange' | 'afterPageSizeChange'
    | 'beforeSelect' | 'afterSelect' | 'selectAll'
    | 'rowClick' | 'rowHover'
    | 'afterExport';

  export interface BeforeSelectEvent {
    rowData: any;
    rowId: string;
    /** Selected row ids before this change */
    currentSelection: string[];
    isCtrlClick: boolean;
    isShiftClick: boolean;
    isDragSelection: boolean;
    /** true when a drag selection starts on rowData */
    dragStart?: boolean;
    /** Cancels this selection (or the drag selection that starts here) */
    preventDefault(): void;
    defaultPrevented: boolean;
  }

  export interface AfterSelectEvent {
    selectedRows: string[];
    selectedData: any[];
    rowData?: any;
    rowId?: string;
    isDragSelection?: boolean;
    dragComplete?: boolean;
  }

  export interface VirtualScrollManager {
    isEnabled(): boolean;
    /** Turns virtual scrolling on or off and renders the table again from the first page */
    setEnabled(enabled: boolean): Promise<void>;
    scrollToRow(index: number): void;
    getVisibleRange(): { start: number; end: number; renderedStart: number; renderedEnd: number };
    getPerformanceStats(): Record<string, string | number> | null;
  }

  export default class Table {
    container: HTMLElement;
    options: TableOptions;
    /** Resolves with the table when the first load and render are done; rejects if they fail */
    ready: Promise<Table>;
    /** Present when the virtualScroll option is an object (the default) */
    virtualScrollManager: VirtualScrollManager | null;

    constructor(container: string | HTMLElement, options?: TableOptions);

    // Data management
    loadData(source: any[] | string | (() => Promise<any[]>)): Promise<void>;
    /** The rows after filters, search and sort (in server mode: the rows of the current page) */
    getData(): any[];
    getOriginalData(): any[];

    // Pagination
    nextPage(): Promise<void>;
    prevPage(): Promise<void>;
    firstPage(): Promise<void>;
    lastPage(): Promise<void>;
    goToPage(pageNumber: number): Promise<void>;
    changePageSize(pageSize: number): Promise<void>;
    getPaginationInfo(): PaginationInfo | null;
    setPaginationEnabled(enabled: boolean): Promise<void>;
    setPaginationMode(mode: 'client' | 'server', serverDataLoader?: ServerLoader): Promise<void>;

    // Sorting
    sort(columnName: string, direction?: 'asc' | 'desc' | null): Promise<void>;
    toggleSort(columnName: string): Promise<void>;
    clearSorting(): Promise<void>;
    getSortState(): SortState;

    // Filtering
    /** Simple filters: { column: value } keeps rows whose value contains the given value (ignoring case) */
    filter(criteria: Record<string, any>): Promise<void>;
    applyFilter(columnName: string, filterConfig: FilterConfig): Promise<void>;
    clearFilter(columnName: string): Promise<void>;
    /** Clears the column filters */
    clearAllFilters(): Promise<void>;
    /** Clears the simple filters and the column filters; the search term stays */
    clearFilters(): Promise<void>;
    getActiveFilters(): Record<string, FilterConfig>;
    getColumnFilter(columnName: string): ColumnFilterState | null;

    // Search
    setSearchTerm(searchTerm: string): Promise<void>;
    getSearchTerm(): string;
    clearSearch(): Promise<void>;
    getSearchInfo(): SearchInfo | null;

    // Selection
    getSelectedData(): any[];
    getSelectedIds(): string[];
    selectRows(rowIds: string | number | Array<string | number>): void;
    deselectRows(rowIds: string | number | Array<string | number>): void;
    clearSelection(): void;
    isRowSelected(rowId: string | number): boolean;
    getSelectionCount(): number;
    enableSelection(): void;
    disableSelection(): void;
    setSelectionMode(mode: 'single' | 'multi'): void;
    /** Selects every row that passes the filters and search (multi mode only); returns the count */
    selectAllRows(): number;

    // Localization
    /** Re-renders with the new language; in server mode no request is sent */
    setLanguage(language: string): Promise<void>;
    getCurrentLanguage(): string;
    getAvailableLanguages(): string[];
    hasLanguage(language: string): boolean;
    addTranslations(language: string, translations: Record<string, string>): void;
    addLanguagePack(language: string, translations: Record<string, string>, setAsCurrent?: boolean): void;
    t(key: string, params?: Record<string, any>): string;
    formatNumber(number: number, options?: Intl.NumberFormatOptions): string;
    formatDate(date: Date | string | number, options?: Intl.DateTimeFormatOptions): string;

    // Events (a listener that throws is reported and does not stop the others;
    // in a beforeSelect listener, throwing or preventDefault() cancels the selection)
    on(event: 'beforeSelect', callback: (event: BeforeSelectEvent) => void): void;
    on(event: 'afterSelect', callback: (event: AfterSelectEvent) => void): void;
    on(event: TablixEventName | (string & {}), callback: (payload?: any) => void): void;
    off(event: TablixEventName | (string & {}), callback: (payload?: any) => void): void;
    clearEvents(event?: string): void;
    trigger(event: string, data?: any): void;

    // Utility
    getOptions(): TableOptions;
    /** Nested groups are merged: setOptions({ search: { placeholder: 'x' } }) keeps the other search options */
    setOptions(newOptions: TableOptions): Promise<void>;
    refreshTable(): Promise<void>;
    /** Removes the table, its DOM listeners and all listeners added with on(); safe to call twice */
    destroy(): void;
  }

  /** $.fn.tablixJS: added by dist/tablix.jquery.js or dist/tablix-jquery-plugin.js */
  export interface TablixJQueryPlugin {
    /** Create a table on every element (chainable). The older form { options: {...} } is also accepted. */
    (options?: TableOptions & { options?: TableOptions }): JQuery;
    /** Promise of the first element's first load */
    (method: 'ready'): Promise<Table>;
    (method: 'getInstance'): Table | null;
    (method: 'getData' | 'getOriginalData' | 'getSelectedData'): any[] | undefined;
    (method: 'getSelectedIds'): string[] | undefined;
    (method: 'getSelectionCount' | 'selectAllRows'): number | undefined;
    (method: 'isRowSelected', rowId: string | number): boolean | undefined;
    (method: 'getPaginationInfo'): PaginationInfo | null | undefined;
    (method: 'getSortState'): SortState | undefined;
    (method: 'getSearchInfo'): SearchInfo | null | undefined;
    (method: 'getSearchTerm' | 'getCurrentLanguage'): string | undefined;
    (method: 'getAvailableLanguages'): string[] | undefined;
    (method: 'getActiveFilters'): Record<string, FilterConfig> | undefined;
    (method: 'getColumnFilter', columnName: string): ColumnFilterState | null | undefined;
    (method: 'getOptions'): TableOptions | undefined;
    /** Any other Table method, run on every element (chainable). 'reload' = loadData, 'refresh' = refreshTable. */
    (method: string, ...args: any[]): JQuery;

    version: string;
    /** Options merged under the options of every new table */
    defaults: TableOptions;
    Table: typeof Table;
    getInstance(element: any): Table | null;
    isInitialized(element: any): boolean;
    /** Destroys every table made by the plugin; returns how many */
    destroyAll(): number;
  }

  global {
    // Type parameters match @types/jquery, so the declarations merge
    interface JQuery<TElement = HTMLElement> {
      tablixJS: TablixJQueryPlugin;
    }
  }

  export { Table };
  export const version: string;
}
