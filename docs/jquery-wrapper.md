# TablixJS jQuery Wrapper

The TablixJS jQuery wrapper provides a familiar jQuery plugin interface for initializing and interacting with TablixJS tables.

## Installation

### Via npm

```bash
npm install tablixjs
```

### Via CDN

```html
<!-- Include jQuery first -->
<script src="https://code.jquery.com/jquery-3.6.0.min.js"></script>

<!-- Include TablixJS and jQuery wrapper -->
<script src="https://unpkg.com/tablixjs@latest/dist/tablix.jquery.min.js"></script>

<!-- Include TablixJS CSS -->
<link rel="stylesheet" href="https://unpkg.com/tablixjs@latest/dist/tablixjs.css">
```

### Manual Download

Download the `tablix.jquery.js` and `tablixjs.css` files from the [releases page](https://github.com/ivkeapp/TablixJS/releases) and include them in your project.

## Basic Usage

### Initialization

Initialize a TablixJS table using jQuery:

```javascript
$('#myTable').tablixJS({
  data: [
    { id: 1, name: 'John Doe', email: 'john@example.com', age: 30 },
    { id: 2, name: 'Jane Smith', email: 'jane@example.com', age: 25 },
    { id: 3, name: 'Bob Johnson', email: 'bob@example.com', age: 35 }
  ],
  columns: [
    { name: 'id', title: 'ID' },
    { name: 'name', title: 'Full Name' },
    { name: 'email', title: 'Email Address' },
    { name: 'age', title: 'Age' }
  ]
});
```

### Alternative Initialization Syntax

The older nested form is still accepted: the keys inside `options` are merged over the top-level keys.

```javascript
$('#myTable').tablixJS({
  data: myData,
  columns: myColumns,
  options: {
    pagination: { pageSize: 20 },
    sorting: { enabled: true },
    filtering: { enabled: true },
    selection: { enabled: true, mode: 'multi' }
  }
});
```

### Default Options

Options set on `$.fn.tablixJS.defaults` are used by every table the plugin creates. The options you pass are merged over them, nested objects included:

```javascript
$.fn.tablixJS.defaults = {
  pagination: { pageSize: 25 },
  controls: { position: 'both' }
};

// pageSize 25, controls on both sides, plus sorting
$('#myTable').tablixJS({ data: myData, columns: myColumns, sorting: { enabled: true } });
```

## Configuration Options

The wrapper accepts all the same options as the core TablixJS library. Here are some common configurations:

### Basic Table with Pagination

```javascript
$('#myTable').tablixJS({
  data: myData,
  columns: myColumns,
  pagination: {
    enabled: true,
    pageSize: 10,
    showPageNumbers: true,
    showPageSizes: true,
    pageSizeOptions: [5, 10, 25, 50]
  }
});
```

### Table with Sorting and Filtering

```javascript
$('#myTable').tablixJS({
  data: myData,
  columns: myColumns,
  sorting: {
    enabled: true,
    mode: 'client'
  },
  filtering: {
    enabled: true,
    showBadges: true
  },
  search: {
    enabled: true,
    placeholder: 'Search records...'
  }
});
```

### Table with Row Selection

```javascript
$('#myTable').tablixJS({
  data: myData,
  columns: myColumns,
  selection: {
    enabled: true,
    mode: 'multi', // 'single' or 'multi'
    dataIdKey: 'id'
  }
});
```

### Table with Virtual Scrolling

```javascript
$('#myTable').tablixJS({
  data: largeDataSet,
  columns: myColumns,
  virtualScroll: {
    enabled: true,
    containerHeight: 400,
    buffer: 5
  }
});
```

## Method Calls

Once initialized, you can call any public TablixJS method by name. There are two kinds of calls:

- **Methods that return a value** (`getData`, `getOriginalData`, `getSelectedData`, `getSelectedIds`, `getSelectionCount`, `isRowSelected`, `selectAllRows`, `getPaginationInfo`, `getSearchTerm`, `getSearchInfo`, `getActiveFilters`, `getColumnFilter`, `getSortState`, `getOptions`, `getCurrentLanguage`, `getAvailableLanguages`, `hasLanguage`, `t`, `formatDate`, `formatNumber`) run on the **first** element of the set and return its value.
- **All other methods** run on **every** element of the set and return the jQuery set, so calls can be chained. When such a method fails (for example a server request in `loadData`), the error is written to the console.

```javascript
// Runs on both tables, then chains
$('#table1, #table2')
  .tablixJS('clearAllFilters')
  .tablixJS('goToPage', 1);

// Returns the value from #table1
var info = $('#table1, #table2').tablixJS('getPaginationInfo');
```

To wait for an asynchronous method, call it on the instance, which returns its Promise:

```javascript
var table = $('#myTable').tablixJS('getInstance');
await table.loadData(newData);
```

### Data Management

```javascript
// Reload table with new data
$('#myTable').tablixJS('loadData', newDataArray);

// Alternative reload method (alias of loadData)
$('#myTable').tablixJS('reload', newDataArray);

// Refresh table with current data (alias of refreshTable)
$('#myTable').tablixJS('refresh');

// Get current data
var currentData = $('#myTable').tablixJS('getData');

// Get original unfiltered data
var originalData = $('#myTable').tablixJS('getOriginalData');
```

### Selection Methods

```javascript
// Get selected row data
var selectedData = $('#myTable').tablixJS('getSelectedData');

// Get selected row IDs
var selectedIds = $('#myTable').tablixJS('getSelectedIds');

// Select rows by ID
$('#myTable').tablixJS('selectRows', [1, 2, 3]);

// Deselect rows by ID
$('#myTable').tablixJS('deselectRows', [1, 2]);

// Clear all selections
$('#myTable').tablixJS('clearSelection');

// Select all visible rows
var selectedCount = $('#myTable').tablixJS('selectAllRows');
```

### Filtering Methods

```javascript
// Apply simple filter (exact match per column)
$('#myTable').tablixJS('filter', { name: 'John' });

// Apply advanced column filter
$('#myTable').tablixJS('applyFilter', 'status', {
  type: 'value',
  values: ['Active', 'Pending']
});

// Clear specific column filter
$('#myTable').tablixJS('clearFilter', 'status');

// Clear all column filters (from applyFilter and the filter menus)
$('#myTable').tablixJS('clearAllFilters');

// Clear the simple filters and the column filters (the search term stays)
$('#myTable').tablixJS('clearFilters');
```

### Sorting Methods

```javascript
// Sort by column
$('#myTable').tablixJS('sort', 'name', 'asc'); // or 'desc'

// Toggle sort for a column
$('#myTable').tablixJS('toggleSort', 'name');

// Clear all sorting
$('#myTable').tablixJS('clearSorting');
```

### Search Methods

```javascript
// Set search term
$('#myTable').tablixJS('setSearchTerm', 'john');

// Clear search
$('#myTable').tablixJS('clearSearch');
```

### Pagination Methods

```javascript
// Navigate pages
$('#myTable').tablixJS('nextPage');
$('#myTable').tablixJS('prevPage');
$('#myTable').tablixJS('firstPage');
$('#myTable').tablixJS('lastPage');

// Go to specific page
$('#myTable').tablixJS('goToPage', 3);

// Change page size
$('#myTable').tablixJS('changePageSize', 25);

// Get pagination info
var pageInfo = $('#myTable').tablixJS('getPaginationInfo');
```

### Localization Methods

```javascript
// Set language
$('#myTable').tablixJS('setLanguage', 'fr');

// Get current language
var currentLang = $('#myTable').tablixJS('getCurrentLanguage');

// Get available languages
var availableLangs = $('#myTable').tablixJS('getAvailableLanguages');
```

### Configuration Methods

```javascript
// Update options
$('#myTable').tablixJS('setOptions', {
  pagination: { pageSize: 20 }
});

// Get current options
var options = $('#myTable').tablixJS('getOptions');
```

### Event Handling

```javascript
// Add event listener on the table itself (see also jQuery Events below)
$('#myTable').tablixJS('on', 'afterLoad', function(data) {
  console.log('Data loaded:', data);
});

// Remove event listener
$('#myTable').tablixJS('off', 'afterLoad', handlerFunction);

// Trigger custom event
$('#myTable').tablixJS('trigger', 'customEvent', customData);
```

### Instance Management

```javascript
// Get the underlying TablixJS instance (null when the element has no table)
var tablixInstance = $('#myTable').tablixJS('getInstance');

// Wait for the first load and render
$('#myTable').tablixJS('ready').then(function(table) {
  console.log('Rows:', table.getData().length);
});

// Destroy the table (every element of the set)
$('#myTable').tablixJS('destroy');
```

`'ready'` returns the Promise of the first element's table. It is rejected when the first load fails, and also when the element has no table.

## jQuery Events

The wrapper forwards TablixJS events as jQuery events with the `tablixjs:` prefix. Every handler gets `(event, payload, table)`: the jQuery event, the event data from TablixJS, and the table instance.

```javascript
$('#myTable')
  .on('tablixjs:afterLoad', function(event, payload, table) {
    console.log('Table loaded:', table.getData().length, 'rows');
  })
  .on('tablixjs:selectionChanged', function(event, selection, table) {
    console.log('Selected rows:', selection.selectedRows.length, selection.selectedData);
  })
  .on('tablixjs:afterFilter', function(event, filterData, instance) {
    console.log('Table filtered:', filterData);
  })
  .on('tablixjs:afterSort', function(event, sortData, instance) {
    console.log('Table sorted:', sortData);
  })
  .on('tablixjs:afterPageChange', function(event, pageInfo, instance) {
    console.log('Page changed:', pageInfo);
  });
```

Attach handlers before you create the table, or on a parent element, to catch the events of the first load: the plugin sends `tablixjs:beforeLoad` right after it creates the table, and `tablixjs:ready` once the first load and render are done.

### Available jQuery Events

| Event | When |
|-------|------|
| `tablixjs:ready` | The first load and render are done (handler gets `(event, table)`) |
| `tablixjs:beforeLoad`, `tablixjs:afterLoad`, `tablixjs:loadError` | Data loading starts, ends, fails |
| `tablixjs:beforeServerLoad`, `tablixjs:afterServerLoad`, `tablixjs:serverLoadError` | A server request starts, ends, fails |
| `tablixjs:beforeRefresh`, `tablixjs:afterRefresh`, `tablixjs:afterRender` | The table is refreshed or rendered |
| `tablixjs:beforeFilter`, `tablixjs:afterFilter` | A filter is applied or cleared |
| `tablixjs:beforeSearch`, `tablixjs:afterSearch` | A search runs |
| `tablixjs:beforeSort`, `tablixjs:afterSort` | Sorting changes |
| `tablixjs:beforePageChange`, `tablixjs:afterPageChange` | The page changes (payload has `oldPage` and `newPage`) |
| `tablixjs:beforePageSizeChange`, `tablixjs:afterPageSizeChange` | The page size changes |
| `tablixjs:beforeSelect`, `tablixjs:afterSelect` | Row selection is about to change, has changed (`afterSelect` payload has `selectedRows` and `selectedData`) |
| `tablixjs:selectionChanged` | Same as `tablixjs:afterSelect`, sent with it |
| `tablixjs:selectAll` | All rows were selected (payload has `selectedIds`, `selectedData` and `count`) |
| `tablixjs:rowClick` | A row was clicked (payload has `rowData` and `rowIndex`) |
| `tablixjs:afterExport` | A CSV export was made |

There are no separate events for one selected or deselected row: use `tablixjs:selectionChanged` and compare `selectedRows`.

## Static Methods

The wrapper provides some static utility methods:

```javascript
// Get TablixJS instance from any element
var instance = $.fn.tablixJS.getInstance('#myTable');

// Check if element has TablixJS initialized
var isInitialized = $.fn.tablixJS.isInitialized('#myTable');

// Destroy all TablixJS instances made by the plugin (also those whose element
// was already removed from the page); returns how many were destroyed
var destroyed = $.fn.tablixJS.destroyAll();

// Options used by every new table
$.fn.tablixJS.defaults = { pagination: { pageSize: 25 } };

// The TablixJS Table class
var Table = $.fn.tablixJS.Table;

// Get wrapper version (the same as the TablixJS version)
console.log('TablixJS jQuery Wrapper version:', $.fn.tablixJS.version);
```

## Multiple Tables

You can initialize multiple tables on the same page:

```javascript
// Initialize multiple tables
$('.data-table').tablixJS({
  pagination: { pageSize: 10 },
  sorting: { enabled: true }
});

// Call methods on specific tables
$('#table1').tablixJS('loadData', data1);
$('#table2').tablixJS('loadData', data2);

// Or call methods on all tables
$('.data-table').tablixJS('clearSearch');
```

Each table gets its own element ids (for example for the search box and page size select), so several tables, and controls shown both above and below a table (`controls: { position: 'both' }`), work on one page.

## Integration with Existing jQuery Code

The wrapper integrates seamlessly with existing jQuery workflows:

```javascript
// Chain with other jQuery methods
$('#myTable')
  .tablixJS(tableOptions)
  .addClass('my-custom-class')
  .on('tablixjs:afterLoad', handleDataLoad);

// Use in jQuery document ready
$(document).ready(function() {
  $('#myTable').tablixJS({
    data: myData,
    columns: myColumns
  });
});

// Dynamic initialization based on data attributes
$('[data-tablix]').each(function() {
  var $table = $(this);
  var config = $table.data('tablix-config');
  $table.tablixJS(config);
});
```

## Error Handling

The wrapper includes error handling for common scenarios:

```javascript
try {
  $('#myTable').tablixJS({
    data: invalidData,
    columns: myColumns
  });
} catch (error) {
  console.error('Failed to initialize table:', error);
}

// Handle load errors with events
$('#myTable').on('tablixjs:loadError', function(event, errorInfo) {
  console.error('Data loading failed:', errorInfo.error);
  // Show user-friendly error message
  alert('Failed to load table data. Please try again.');
});
```

## Performance Tips

1. **Batch Updates**: When making multiple changes, consider destroying and reinitializing rather than multiple method calls.

2. **Event Debouncing**: For frequently triggered events, consider debouncing your handlers:

```javascript
let searchTimeout;
$('#searchInput').on('input', function() {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => {
    $('#myTable').tablixJS('setSearchTerm', $(this).val());
  }, 300);
});
```

3. **Virtual Scrolling**: For large datasets, enable virtual scrolling:

```javascript
$('#myTable').tablixJS({
  data: largeDataSet,
  columns: myColumns,
  virtualScroll: { enabled: true }
});
```

## Migration from Other Table Libraries

### From DataTables

```javascript
// DataTables initialization
$('#myTable').DataTable({
  data: myData,
  columns: myColumns
});

// TablixJS equivalent
$('#myTable').tablixJS({
  data: myData,
  columns: myColumns,
  pagination: { enabled: true },
  sorting: { enabled: true },
  search: { enabled: true }
});
```

### From jQuery Table Plugins

Most jQuery table plugins follow similar patterns. Replace the plugin name and adjust the options structure:

```javascript
// Generic jQuery table plugin
$('#myTable').someTablePlugin({
  data: myData,
  pagination: true,
  sorting: true
});

// TablixJS equivalent
$('#myTable').tablixJS({
  data: myData,
  pagination: { enabled: true },
  sorting: { enabled: true }
});
```

## Browser Support

The jQuery wrapper supports the same browsers as the core TablixJS library:

- Chrome 60+
- Firefox 55+
- Safari 12+
- Edge 79+
- Internet Explorer 11 (with polyfills)

## Troubleshooting

### Common Issues

1. **jQuery not loaded**: Ensure jQuery is loaded before the TablixJS wrapper.
2. **CSS not included**: Make sure to include the TablixJS CSS file.
3. **Method not found**: Check that the table is initialized before calling methods.
4. **Data not displaying**: Verify that your data array contains objects with properties matching column names.

### Debugging

Enable debugging mode to get more detailed console output:

```javascript
$('#myTable').tablixJS({
  data: myData,
  columns: myColumns,
  debug: true
});
```

Or check if the table is properly initialized:

```javascript
if ($.fn.tablixJS.isInitialized('#myTable')) {
  console.log('Table is initialized');
} else {
  console.log('Table is not initialized');
}
```
