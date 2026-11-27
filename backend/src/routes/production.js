// src/routes/production.js
import express from 'express';
import { query, withTransaction } from '../db/pool.js';

const router = express.Router();

// Get BOMs with items and material details
router.get('/boms', async (req, res) => {
  try {
    const bomsRes = await query(
      `SELECT b.*, pv.name AS variant_name, pv.sku, p.name AS product_name
       FROM boms b
       JOIN product_variants pv ON b.product_variant_id = pv.id
       JOIN products p ON pv.product_id = p.id
       WHERE b.is_active = 1`
    );
    const boms = bomsRes.rows;

    for (const b of boms) {
      const itemsRes = await query(
        `SELECT bi.*,
                CASE WHEN bi.material_type = 'RAW_MATERIAL' THEN rm.name ELSE pm.name END AS material_name,
                CASE WHEN bi.material_type = 'RAW_MATERIAL' THEN rm.unit ELSE pm.unit END AS material_unit,
                CASE WHEN bi.material_type = 'RAW_MATERIAL' THEN rm.weighted_avg_rate_paisa ELSE pm.weighted_avg_rate_paisa END AS rate_paisa,
                CASE WHEN bi.material_type = 'RAW_MATERIAL' THEN rm.current_stock ELSE pm.current_stock END AS current_stock
         FROM bom_items bi
         LEFT JOIN raw_materials rm ON bi.raw_material_id = rm.id
         LEFT JOIN packaging_materials pm ON bi.packaging_material_id = pm.id
         WHERE bi.bom_id = $1`,
        [b.id]
      );
      b.items = itemsRes.rows;
    }

    res.json(boms);
  } catch (err) {
    console.error('Get BOMs error:', err);
    res.status(500).json({ error: 'Failed to fetch BOMs' });
  }
});

// Create a production run and auto-update stock
router.post('/', async (req, res) => {
  const {
    product_variant_id,
    bom_id,
    batch_number,
    expected_output_qty,
    actual_good_qty,
    damaged_packaging_qty = 0,
    wastage_qty = 0,
    labour_cost_paisa = 50000, // default ₹500
    overhead_cost_paisa = 30000, // default ₹300
    created_by = 1,
    notes = ''
  } = req.body;

  if (!product_variant_id || !bom_id || !expected_output_qty || !actual_good_qty) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    const result = await withTransaction(async (client) => {
      // 1. Fetch BOM items to calculate materials and deduct stock
      const bomItemsRes = await client.query(
        `SELECT bi.*,
                CASE WHEN bi.material_type = 'RAW_MATERIAL' THEN rm.weighted_avg_rate_paisa ELSE pm.weighted_avg_rate_paisa END AS rate_paisa
         FROM bom_items bi
         LEFT JOIN raw_materials rm ON bi.raw_material_id = rm.id
         LEFT JOIN packaging_materials pm ON bi.packaging_material_id = pm.id
         WHERE bi.bom_id = $1`,
        [bom_id]
      );
      const bomItems = bomItemsRes.rows;

      const scale = actual_good_qty / expected_output_qty;
      let rawMaterialCost = 0;
      let packagingCost = 0;

      // 2. Insert production run header
      const runNumber = `RUN-${Date.now()}`;
      const batchNo = batch_number || `BATCH-${Date.now().toString().slice(-6)}`;
      const yieldVariance = Number((((actual_good_qty - expected_output_qty) / expected_output_qty) * 100).toFixed(2));

      // Calculate material costs
      for (const item of bomItems) {
        const qtyUsed = Number((item.quantity * scale).toFixed(4));
        const rate = item.rate_paisa || 0;
        const lineCost = Math.round(qtyUsed * rate);

        if (item.material_type === 'RAW_MATERIAL') {
          rawMaterialCost += lineCost;
        } else {
          packagingCost += lineCost;
        }
      }

      // Add cost of damaged packaging if any
      const damagedPkgCost = Math.round(damaged_packaging_qty * 250); // ₹2.50 per damaged pouch approx
      packagingCost += damagedPkgCost;

      const totalCost = rawMaterialCost + packagingCost + labour_cost_paisa + overhead_cost_paisa;
      const costPerPacket = Math.round(totalCost / actual_good_qty);

      const runRes = await client.query(
        `INSERT INTO production_runs (
          run_number, product_variant_id, bom_id, batch_number, expected_output_qty,
          actual_good_qty, damaged_packaging_qty, wastage_qty, yield_variance_percent,
          raw_material_cost_paisa, packaging_cost_paisa, labour_cost_paisa, overhead_cost_paisa,
          total_cost_paisa, cost_per_packet_paisa, notes, created_by
        ) VALUES (
          $1, $2, $3, $4, $5,
          $6, $7, $8, $9,
          $10, $11, $12, $13,
          $14, $15, $16, $17
        ) RETURNING id, run_number`,
        [
          runNumber, product_variant_id, bom_id, batchNo, expected_output_qty,
          actual_good_qty, damaged_packaging_qty, wastage_qty, yieldVariance,
          rawMaterialCost, packagingCost, labour_cost_paisa, overhead_cost_paisa,
          totalCost, costPerPacket, notes, created_by
        ]
      );
      const runId = runRes.rows[0].id;

      // 3. Deduct consumed raw materials and packaging materials & record movements
      for (const item of bomItems) {
        const qtyUsed = Number((item.quantity * scale).toFixed(4));
        if (item.material_type === 'RAW_MATERIAL') {
          await client.query(
            `UPDATE raw_materials SET current_stock = MAX(0, current_stock - $1) WHERE id = $2`,
            [qtyUsed, item.raw_material_id]
          );
          await client.query(
            `INSERT INTO inventory_movements (material_type, material_id, movement_type, quantity, unit, reference_id)
             VALUES ('RAW_MATERIAL', $1, 'PRODUCTION_ISSUE', -$2, $3, $4)`,
            [item.raw_material_id, qtyUsed, item.unit, runId]
          );
        } else {
          const totalPkgUsed = qtyUsed + (item.packaging_role === 'PRIMARY' ? Number(damaged_packaging_qty) : 0);
          await client.query(
            `UPDATE packaging_materials SET current_stock = MAX(0, current_stock - $1) WHERE id = $2`,
            [totalPkgUsed, item.packaging_material_id]
          );
          await client.query(
            `INSERT INTO inventory_movements (material_type, material_id, movement_type, quantity, unit, reference_id)
             VALUES ('PACKAGING', $1, 'PRODUCTION_ISSUE', -$2, $3, $4)`,
            [item.packaging_material_id, totalPkgUsed, item.unit, runId]
          );
        }
      }

      // 4. Add finished goods to stock
      await client.query(
        `UPDATE product_variants SET current_stock = current_stock + $1 WHERE id = $2`,
        [actual_good_qty, product_variant_id]
      );
      await client.query(
        `INSERT INTO inventory_movements (material_type, material_id, movement_type, quantity, unit, reference_id)
         VALUES ('FINISHED', $1, 'PRODUCTION_RECEIPT', $2, 'packets', $3)`,
        [product_variant_id, actual_good_qty, runId]
      );

      return {
        id: runId,
        run_number: runNumber,
        actual_good_qty,
        total_cost_paisa: totalCost,
        cost_per_packet_paisa: costPerPacket,
        yield_variance_percent: yieldVariance
      };
    });

    res.status(201).json(result);
  } catch (err) {
    console.error('Create production run failed:', err);
    res.status(500).json({ error: err.message || 'Failed to create production run' });
  }
});

// List production runs
router.get('/', async (req, res) => {
  const limit = parseInt(req.query.limit) || 50;
  const offset = parseInt(req.query.offset) || 0;
  try {
    const rows = await query(
      `SELECT pr.*, pv.name AS variant_name, pv.sku
       FROM production_runs pr
       JOIN product_variants pv ON pr.product_variant_id = pv.id
       ORDER BY pr.id DESC LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    res.json(rows.rows);
  } catch (err) {
    console.error('List production runs error:', err);
    res.status(500).json({ error: 'Failed to list' });
  }
});

// Get a production run by id
router.get('/:id', async (req, res) => {
  try {
    const runRes = await query(
      `SELECT pr.*, pv.name AS variant_name, pv.sku
       FROM production_runs pr
       JOIN product_variants pv ON pr.product_variant_id = pv.id
       WHERE pr.id = $1`,
      [req.params.id]
    );
    if (runRes.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    res.json(runRes.rows[0]);
  } catch (err) {
    console.error('Get production run error:', err);
    res.status(500).json({ error: 'Failed to fetch' });
  }
});

export default router;
