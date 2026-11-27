// src/routes/inventory.js
import express from 'express';
import { query, withTransaction } from '../db/pool.js';

const router = express.Router();

// Raw materials
router.get('/raw-materials', async (req, res) => {
  try {
    const r = await query('SELECT * FROM raw_materials ORDER BY id ASC');
    res.json(r.rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Packaging materials
router.get('/packaging-materials', async (req, res) => {
  try {
    const r = await query('SELECT * FROM packaging_materials ORDER BY id ASC');
    res.json(r.rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Product variants (finished goods)
router.get('/product-variants', async (req, res) => {
  try {
    const r = await query(
      `SELECT pv.*, p.name AS product_name, p.hsn_code, p.gst_rate_percent
       FROM product_variants pv
       JOIN products p ON pv.product_id = p.id
       ORDER BY pv.id ASC`
    );
    res.json(r.rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Inventory movements with resolved names
router.get('/movements', async (req, res) => {
  try {
    const r = await query(
      `SELECT im.*,
              CASE
                WHEN im.material_type = 'RAW_MATERIAL' THEN rm.name
                WHEN im.material_type = 'PACKAGING' THEN pm.name
                ELSE pv.name
              END AS item_name
       FROM inventory_movements im
       LEFT JOIN raw_materials rm ON im.material_type = 'RAW_MATERIAL' AND im.material_id = rm.id
       LEFT JOIN packaging_materials pm ON im.material_type = 'PACKAGING' AND im.material_id = pm.id
       LEFT JOIN product_variants pv ON im.material_type = 'FINISHED' AND im.material_id = pv.id
       ORDER BY im.id DESC LIMIT 100`
    );
    res.json(r.rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Inward / Adjustment endpoint
router.post('/adjust', async (req, res) => {
  const { material_type, material_id, quantity, movement_type = 'PURCHASE', unit = 'units', notes = '' } = req.body;
  if (!material_type || !material_id || quantity === undefined || isNaN(Number(quantity))) {
    return res.status(400).json({ error: 'material_type, material_id, and numeric quantity are required' });
  }

  const change = Number(quantity);

  try {
    const result = await withTransaction(async (client) => {
      let targetTable = '';
      if (material_type === 'RAW_MATERIAL') targetTable = 'raw_materials';
      else if (material_type === 'PACKAGING') targetTable = 'packaging_materials';
      else if (material_type === 'FINISHED') targetTable = 'product_variants';
      else throw new Error('Invalid material_type');

      // Update current stock
      await client.query(
        `UPDATE ${targetTable} SET current_stock = MAX(0, current_stock + $1) WHERE id = $2`,
        [change, material_id]
      );

      // Record movement
      await client.query(
        `INSERT INTO inventory_movements (material_type, material_id, movement_type, quantity, unit, reference_id)
         VALUES ($1, $2, $3, $4, $5, 0)`,
        [material_type, material_id, movement_type, change, unit]
      );

      const updated = await client.query(`SELECT * FROM ${targetTable} WHERE id = $1`, [material_id]);
      return updated.rows[0];
    });

    res.json(result);
  } catch (err) {
    console.error('Stock adjustment error:', err);
    res.status(500).json({ error: err.message || 'Failed to adjust stock' });
  }
});

export default router;
