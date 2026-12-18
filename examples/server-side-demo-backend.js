/**
 * TablixJS Server-Side Demo - Sample Backend
 *
 * A small Express.js server with the API contract of TablixJS server-side mode.
 * server-side-demo.html uses it when opened with ?backend=http://localhost:3002;
 * without that parameter the page answers in the browser with the same logic
 * (server-side-demo-data.js).
 *
 * Run it (Express and cors are not dependencies of TablixJS):
 *   npm install --no-save express cors
 *   node examples/server-side-demo-backend.js
 *
 * ENDPOINT: http://localhost:3002/api/getTable
 * METHOD: POST
 *
 * Request body:
 * {
 *   page: number,                 // Current page (1-based)
 *   pageSize: number,             // Rows per page
 *   sort: { column?, direction? }, // {} when not sorted
 *   filters: {                    // {} when there are no filters
 *     [columnName]: { type: 'value', values: string[] }
 *                 | { type: 'condition', conditions: [{ operator, value }] }
 *   },
 *   search: string                // Global search term
 * }
 *
 * Response: { data: Array, totalRows: number }
 */

import express from 'express';
import cors from 'cors';
import { generateSampleData, queryTable } from './server-side-demo-data.js';

const app = express();
const PORT = 3002;

app.use(cors());
app.use(express.json());

const allData = generateSampleData(100);

app.post('/api/getTable', (req, res) => {
  console.log('📊 Request:', JSON.stringify(req.body));
  try {
    const params = req.body || {};
    const result = queryTable(allData, params);
    const pageSize = params.pageSize || 10;
    const totalPages = Math.ceil(result.totalRows / pageSize);
    const page = params.page || 1;

    console.log(`📄 Page ${page}/${totalPages}: ${result.data.length} of ${result.totalRows} rows`);
    res.json({
      ...result,
      // Not used by TablixJS
      meta: { page, pageSize, totalPages, hasNextPage: page < totalPages, hasPrevPage: page > 1 }
    });
  } catch (error) {
    console.error('❌ Error processing request:', error);
    res.status(500).json({ error: 'Internal server error', message: error.message });
  }
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log('');
  console.log('🚀 TablixJS Demo Backend Server Started');
  console.log(`📊 Table endpoint: http://localhost:${PORT}/api/getTable`);
  console.log(`💚 Health check: http://localhost:${PORT}/health`);
  console.log('📝 Sample data: 100 rows');
  console.log('');
  console.log(`Open: examples/server-side-demo.html?backend=http://localhost:${PORT}`);
  console.log('');
});
