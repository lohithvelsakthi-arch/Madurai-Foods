// src/routes/orders.js
import express from 'express';
import { query, withTransaction } from '../db/pool.js';

const router = express.Router();

// Create a new order
router.post('/', async (req, res) => {
  let { customer_id, salesman_id, items } = req.body;
  salesman_id = salesman_id || req.body.created_by || 1;
  if (!customer_id || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'customer_id and items[] required' });
  }
  try {
    const result = await withTransaction(async (client) => {
      const orderNumber = 'ORD-' + Date.now();
      const orderRes = await client.query(
        `INSERT INTO sales_orders (order_number, customer_id, salesman_id, status, subtotal_paisa, tax_total_paisa)
         VALUES ($1, $2, $3, 'SUBMITTED', 0, 0) RETURNING id, order_number`,
        [orderNumber, customer_id, salesman_id]
      );
      const orderId = orderRes.rows[0].id;
      let subtotal = 0;
      for (const it of items) {
        const { product_variant_id, quantity, unit_price_paisa } = it;
        const lineTotal = Math.round(Number(quantity) * Number(unit_price_paisa));
        subtotal += lineTotal;
        await client.query(
          `INSERT INTO sales_order_items (sales_order_id, product_variant_id, quantity, unit_price_paisa, total_price_paisa)
           VALUES ($1, $2, $3, $4, $5)`,
          [orderId, product_variant_id, quantity, unit_price_paisa, lineTotal]
        );
      }
      const taxTotal = Math.round(subtotal * 0.05); // 5% GST
      await client.query(
        `UPDATE sales_orders SET subtotal_paisa = $1, tax_total_paisa = $2 WHERE id = $3`,
        [subtotal, taxTotal, orderId]
      );
      return { order_id: orderId, order_number: orderRes.rows[0].order_number, subtotal_paisa: subtotal, tax_total_paisa: taxTotal };
    });
    res.status(201).json(result);
  } catch (err) {
    console.error('Create order failed:', err);
    res.status(500).json({ error: 'Failed to create order' });
  }
});

// List orders
router.get('/', async (req, res) => {
  const limit = parseInt(req.query.limit) || 100;
  const offset = parseInt(req.query.offset) || 0;
  const status = req.query.status;
  try {
    let sql = `SELECT so.*, c.name AS customer_name, c.state AS customer_state, u.name AS salesman_name,
                      inv.invoice_number, inv.id AS invoice_id
               FROM sales_orders so
               LEFT JOIN customers c ON so.customer_id = c.id
               LEFT JOIN users u ON so.salesman_id = u.id
               LEFT JOIN invoices inv ON inv.sales_order_id = so.id`;
    const params = [];
    if (status && status !== 'ALL') {
      sql += ` WHERE so.status = $1`;
      params.push(status);
    }
    sql += ` ORDER BY so.id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(limit, offset);

    const result = await query(sql, params);
    res.json(result.rows);
  } catch (err) {
    console.error('List orders error:', err);
    res.status(500).json({ error: 'Failed to list orders' });
  }
});

// Get order by id with customer details and line items
router.get('/:id', async (req, res) => {
  try {
    const orderRes = await query(
      `SELECT so.*, c.name AS customer_name, c.state AS customer_state, c.gstin AS customer_gstin,
              c.address AS customer_address, c.phone AS customer_phone, c.email AS customer_email,
              u.name AS salesman_name, inv.invoice_number, inv.id AS invoice_id
       FROM sales_orders so
       LEFT JOIN customers c ON so.customer_id = c.id
       LEFT JOIN users u ON so.salesman_id = u.id
       LEFT JOIN invoices inv ON inv.sales_order_id = so.id
       WHERE so.id = $1`,
      [req.params.id]
    );
    if (orderRes.rows.length === 0) return res.status(404).json({ error: 'Order not found' });
    const order = orderRes.rows[0];

    const itemsRes = await query(
      `SELECT soi.*, pv.name AS variant_name, pv.sku, pv.current_stock
       FROM sales_order_items soi
       JOIN product_variants pv ON soi.product_variant_id = pv.id
       WHERE soi.sales_order_id = $1`,
      [req.params.id]
    );
    order.items = itemsRes.rows;
    res.json(order);
  } catch (err) {
    console.error('Get order error:', err);
    res.status(500).json({ error: 'Failed to fetch order' });
  }
});

// Update order status with inventory deduction on DISPATCH
router.patch('/:id/status', async (req, res) => {
  const { status } = req.body;
  const valid = ['SUBMITTED', 'APPROVED', 'REJECTED', 'INVOICED', 'DISPATCHED'];
  if (!status || !valid.includes(status)) {
    return res.status(400).json({ error: `Status must be one of: ${valid.join(', ')}` });
  }
  try {
    const updated = await withTransaction(async (client) => {
      const currentRes = await client.query('SELECT status FROM sales_orders WHERE id = $1', [req.params.id]);
      if (currentRes.rows.length === 0) throw new Error('Order not found');
      const prevStatus = currentRes.rows[0].status;

      // If transitioning to DISPATCHED for the first time, deduct finished goods from stock
      if (status === 'DISPATCHED' && prevStatus !== 'DISPATCHED') {
        const items = await client.query('SELECT product_variant_id, quantity FROM sales_order_items WHERE sales_order_id = $1', [req.params.id]);
        for (const it of items.rows) {
          await client.query(
            `UPDATE product_variants SET current_stock = MAX(0, current_stock - $1) WHERE id = $2`,
            [it.quantity, it.product_variant_id]
          );
          await client.query(
            `INSERT INTO inventory_movements (material_type, material_id, movement_type, quantity, unit, reference_id)
             VALUES ('FINISHED', $1, 'DISPATCH', -$2, 'packets', $3)`,
            [it.product_variant_id, it.quantity, req.params.id]
          );
        }
      }

      const result = await client.query(
        `UPDATE sales_orders SET status = $1 WHERE id = $2 RETURNING *`,
        [status, req.params.id]
      );
      return result.rows[0];
    });

    res.json(updated);
  } catch (err) {
    console.error('Update status error:', err);
    res.status(500).json({ error: err.message || 'Failed to update status' });
  }
});

export default router;
