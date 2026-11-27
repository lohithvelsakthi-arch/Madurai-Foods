// src/routes/reports.js
import express from 'express';
import { query } from '../db/pool.js';

const router = express.Router();

// Executive dashboard summary
router.get('/dashboard', async (req, res) => {
  try {
    // 1. Order stats
    const ordersRes = await query(
      `SELECT
         COUNT(*) AS total_orders,
         COALESCE(SUM(subtotal_paisa + tax_total_paisa), 0) AS total_order_value_paisa,
         SUM(CASE WHEN status = 'SUBMITTED' THEN 1 ELSE 0 END) AS pending_orders,
         SUM(CASE WHEN status = 'APPROVED' THEN 1 ELSE 0 END) AS approved_orders,
         SUM(CASE WHEN status = 'INVOICED' THEN 1 ELSE 0 END) AS invoiced_orders,
         SUM(CASE WHEN status = 'DISPATCHED' THEN 1 ELSE 0 END) AS dispatched_orders
       FROM sales_orders`
    );

    // 2. Invoiced revenue
    const invRes = await query(
      `SELECT
         COUNT(*) AS total_invoices,
         COALESCE(SUM(total_amount_paisa), 0) AS total_invoiced_paisa,
         COALESCE(SUM(cgst_paisa), 0) AS total_cgst_paisa,
         COALESCE(SUM(sgst_paisa), 0) AS total_sgst_paisa,
         COALESCE(SUM(igst_paisa), 0) AS total_igst_paisa
       FROM invoices`
    );

    // 3. Production stats
    const prodRes = await query(
      `SELECT
         COUNT(*) AS total_runs,
         COALESCE(SUM(actual_good_qty), 0) AS total_packets_produced,
         COALESCE(SUM(total_cost_paisa), 0) AS total_production_cost_paisa,
         COALESCE(AVG(cost_per_packet_paisa), 0) AS avg_cost_per_packet_paisa,
         COALESCE(SUM(damaged_packaging_qty), 0) AS total_damaged_pouches,
         COALESCE(SUM(wastage_qty), 0) AS total_wastage_kg
       FROM production_runs`
    );

    // 4. Low stock alerts
    const lowRm = await query(`SELECT id, code, name, unit, current_stock, reorder_level FROM raw_materials WHERE current_stock <= reorder_level`);
    const lowPkg = await query(`SELECT id, code, name, unit, current_stock, reorder_level FROM packaging_materials WHERE current_stock <= reorder_level`);
    const lowFg = await query(`SELECT id, sku, name, stock_unit AS unit, current_stock, reorder_level FROM product_variants WHERE current_stock <= reorder_level`);

    const lowStockAlerts = [
      ...lowRm.rows.map(r => ({ ...r, category: 'RAW_MATERIAL' })),
      ...lowPkg.rows.map(r => ({ ...r, category: 'PACKAGING' })),
      ...lowFg.rows.map(r => ({ ...r, category: 'FINISHED' }))
    ];

    res.json({
      orders: ordersRes.rows[0],
      invoices: invRes.rows[0],
      production: prodRes.rows[0],
      low_stock_alerts: lowStockAlerts
    });
  } catch (err) {
    console.error('Reports dashboard error:', err);
    res.status(500).json({ error: 'Failed to generate report' });
  }
});

export default router;
