// src/server.js
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { getPool } from './db/pool.js';
import { runMigrations } from './db/migrate.js';
import { seedDatabase } from './db/seed.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json());
app.use(morgan('dev'));

// Health check
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Authentication routes
import authRouter from './routes/auth.js';
app.use('/api/auth', authRouter);

// API routes
import ordersRouter from './routes/orders.js';
import productionRouter from './routes/production.js';
import inventoryRouter from './routes/inventory.js';
import invoicesRouter from './routes/invoices.js';
import reportsRouter from './routes/reports.js';
app.use('/api/orders', ordersRouter);
app.use('/api/production', productionRouter);
app.use('/api/inventory', inventoryRouter);
app.use('/api/invoices', invoicesRouter);
app.use('/api/reports', reportsRouter);

// Customers & suppliers & products list endpoints
import { query } from './db/pool.js';
app.get('/api/customers', async (req, res) => {
  try { const r = await query('SELECT * FROM customers'); res.json(r.rows); }
  catch (e) { res.status(500).json({ error: e.message }); }
});
app.get('/api/suppliers', async (req, res) => {
  try { const r = await query('SELECT * FROM suppliers'); res.json(r.rows); }
  catch (e) { res.status(500).json({ error: e.message }); }
});
app.get('/api/products', async (req, res) => {
  try {
    const r = await query(`SELECT pv.*, p.name AS product_name, p.hsn_code, p.gst_rate_percent
      FROM product_variants pv JOIN products p ON pv.product_id = p.id`);
    res.json(r.rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.get('/api/boms', async (req, res) => {
  try {
    const r = await query(`SELECT b.*, pv.name AS variant_name, pv.sku, p.name AS product_name
      FROM boms b
      JOIN product_variants pv ON b.product_variant_id = pv.id
      JOIN products p ON pv.product_id = p.id WHERE b.is_active = 1`);
    res.json(r.rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.get('/api/users', async (req, res) => {
  try {
    const r = await query(`SELECT u.id, u.name, u.email, u.phone, r.name AS role
      FROM users u JOIN roles r ON u.role_id = r.id`);
    res.json(r.rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Serve frontend AFTER API routes
const frontendPath = path.resolve(__dirname, '..', '..', 'frontend');
app.use(express.static(frontendPath));
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Endpoint not found' });
  }
  res.sendFile(path.join(frontendPath, 'index.html'));
});

const PORT = process.env.PORT || 4000;

async function start() {
  try {
    await runMigrations();
    await seedDatabase();
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server listening on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
