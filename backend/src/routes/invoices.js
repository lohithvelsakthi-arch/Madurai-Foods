// src/routes/invoices.js
import express from 'express';
import { query, withTransaction } from '../db/pool.js';

const router = express.Router();

// List all invoices
router.get('/', async (req, res) => {
  try {
    const result = await query(
      `SELECT inv.*, so.order_number, c.name AS customer_name, c.state AS customer_state, c.gstin AS customer_gstin
       FROM invoices inv
       JOIN sales_orders so ON inv.sales_order_id = so.id
       JOIN customers c ON so.customer_id = c.id
       ORDER BY inv.id DESC`
    );
    res.json(result.rows);
  } catch (err) {
    console.error('List invoices error:', err);
    res.status(500).json({ error: 'Failed to list invoices' });
  }
});

// Get invoice by id with full details
router.get('/:id', async (req, res) => {
  try {
    const invRes = await query(
      `SELECT inv.*, so.order_number, so.order_date, c.name AS customer_name, c.state AS customer_state,
              c.gstin AS customer_gstin, c.address AS customer_address, c.phone AS customer_phone
       FROM invoices inv
       JOIN sales_orders so ON inv.sales_order_id = so.id
       JOIN customers c ON so.customer_id = c.id
       WHERE inv.id = $1`,
      [req.params.id]
    );
    if (invRes.rows.length === 0) return res.status(404).json({ error: 'Invoice not found' });
    const invoice = invRes.rows[0];

    const itemsRes = await query(
      `SELECT soi.*, pv.name AS variant_name, pv.sku, p.hsn_code, p.gst_rate_percent
       FROM sales_order_items soi
       JOIN product_variants pv ON soi.product_variant_id = pv.id
       JOIN products p ON pv.product_id = p.id
       WHERE soi.sales_order_id = $1`,
      [invoice.sales_order_id]
    );
    invoice.items = itemsRes.rows;
    res.json(invoice);
  } catch (err) {
    console.error('Get invoice error:', err);
    res.status(500).json({ error: 'Failed to fetch invoice' });
  }
});

// Create invoice from an approved order
router.post('/create-from-order', async (req, res) => {
  const { sales_order_id } = req.body;
  if (!sales_order_id) return res.status(400).json({ error: 'sales_order_id is required' });

  try {
    const result = await withTransaction(async (client) => {
      // 1. Fetch sales order and customer
      const soRes = await client.query(
        `SELECT so.*, c.state AS customer_state FROM sales_orders so
         JOIN customers c ON so.customer_id = c.id
         WHERE so.id = $1`,
        [sales_order_id]
      );
      if (soRes.rows.length === 0) throw new Error('Sales order not found');
      const order = soRes.rows[0];

      // Check if already invoiced
      const existingInv = await client.query(
        'SELECT id, invoice_number FROM invoices WHERE sales_order_id = $1',
        [sales_order_id]
      );
      if (existingInv.rows.length > 0) {
        return existingInv.rows[0];
      }

      const taxableValue = order.subtotal_paisa;
      const isIntraState = (order.customer_state || '').trim().toLowerCase() === 'tamil nadu';

      let cgst = 0;
      let sgst = 0;
      let igst = 0;

      if (isIntraState) {
        // 2.5% CGST + 2.5% SGST = 5% total
        cgst = Math.round(taxableValue * 0.025);
        sgst = Math.round(taxableValue * 0.025);
      } else {
        // 5% IGST for interstate
        igst = Math.round(taxableValue * 0.05);
      }

      const totalAmount = taxableValue + cgst + sgst + igst;
      const invoiceNumber = 'INV-' + Date.now();

      // 2. Insert invoice
      const invRes = await client.query(
        `INSERT INTO invoices (sales_order_id, invoice_number, taxable_value_paisa, cgst_paisa, sgst_paisa, igst_paisa, total_amount_paisa)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, invoice_number`,
        [sales_order_id, invoiceNumber, taxableValue, cgst, sgst, igst, totalAmount]
      );

      // 3. Update sales order status to INVOICED
      await client.query(
        `UPDATE sales_orders SET status = 'INVOICED' WHERE id = $1`,
        [sales_order_id]
      );

      return invRes.rows[0];
    });

    res.status(201).json(result);
  } catch (err) {
    console.error('Create invoice error:', err);
    res.status(500).json({ error: err.message || 'Failed to create invoice' });
  }
});

export default router;
