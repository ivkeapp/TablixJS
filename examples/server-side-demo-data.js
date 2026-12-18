/**
 * TablixJS server-side demo: the data and the request handling of the demo "server".
 *
 * Used by server-side-demo-backend.js (Node + Express) and by server-side-demo.html,
 * which answers in the browser when no backend URL is given. Both follow the same
 * contract: TablixJS sends { page, pageSize, sort, filters, search } and gets
 * { data, totalRows } back.
 */

const CATEGORIES = ['Alpha', 'Beta', 'Gamma', 'Delta'];

/**
 * Sample rows. The values are fixed, so every run shows the same data.
 * @param {number} count - Number of rows
 * @returns {Object[]}
 */
export function generateSampleData(count = 100) {
  const data = [];
  for (let i = 1; i <= count; i++) {
    data.push({
      id: i,
      test_id: `ID-${i.toString().padStart(3, '0')}`,
      test_name: `Item ${String.fromCharCode(65 + (i % 26))}${i}`,
      test_category: CATEGORIES[i % 4],
      test_value: (i * 379) % 1000,
      test_date: new Date(Date.UTC(2024, 0, 1 + (i % 30))).toISOString().split('T')[0]
    });
  }
  return data;
}

// The condition operators of the TablixJS filter menu (case-insensitive, like the client)
const text = value => String(value ?? '').toLowerCase();
const OPERATORS = {
  none: () => true,
  isEmpty: value => value === null || value === undefined || value === '',
  isNotEmpty: value => value !== null && value !== undefined && value !== '',
  equals: (value, filterValue) => text(value) === text(filterValue),
  notEquals: (value, filterValue) => text(value) !== text(filterValue),
  beginsWith: (value, filterValue) => text(value).startsWith(text(filterValue)),
  endsWith: (value, filterValue) => text(value).endsWith(text(filterValue)),
  contains: (value, filterValue) => text(value).includes(text(filterValue)),
  notContains: (value, filterValue) => !text(value).includes(text(filterValue))
};

function matchesFilter(row, columnName, filter) {
  const value = row[columnName];

  if (filter.type === 'value') {
    return !Array.isArray(filter.values) || filter.values.includes(String(value));
  }

  if (filter.type === 'condition') {
    // Every condition must match (AND), as in the client
    return (filter.conditions || []).every(condition => {
      const operator = OPERATORS[condition.operator];
      return operator ? operator(value, condition.value) : true;
    });
  }

  return true;
}

function compare(a, b) {
  if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  }
  return text(a).localeCompare(text(b));
}

/**
 * Answer one TablixJS server request
 * @param {Object[]} allData - All rows on the "server"
 * @param {Object} params - { page, pageSize, sort, filters, search }
 * @returns {{ data: Object[], totalRows: number }}
 */
export function queryTable(allData, params = {}) {
  const { page = 1, pageSize = 10, sort = {}, filters = {}, search = '' } = params;
  let rows = [...allData];

  // Global search over every value
  const term = text(search).trim();
  if (term) {
    rows = rows.filter(row => Object.values(row).some(value => text(value).includes(term)));
  }

  // Column filters
  Object.entries(filters || {}).forEach(([columnName, filter]) => {
    rows = rows.filter(row => matchesFilter(row, columnName, filter));
  });

  // Sorting
  if (sort && sort.column) {
    const direction = sort.direction === 'desc' ? -1 : 1;
    rows.sort((a, b) => compare(a[sort.column], b[sort.column]) * direction);
  }

  const start = (page - 1) * pageSize;
  return {
    data: rows.slice(start, start + pageSize),
    totalRows: rows.length
  };
}
