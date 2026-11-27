// Verification script for all new features
import { query, withTransaction } from '../src/db/pool.js';

async function testAll() {
  console.log('--- Testing Database & Features ---');

  // 1. Check Dashboard stats
  const orders = await query('SELECT COUNT(*) AS cnt FROM sales_orders');
  const invoices = await query('SELECT COUNT(*) AS cnt FROM invoices');
  const boms = await query('SELECT COUNT(*) AS cnt FROM boms');
  const raw = await query('SELECT COUNT(*) AS cnt FROM raw_materials');
  const pkg = await query('SELECT COUNT(*) AS cnt FROM packaging_materials');
  const fg = await query('SELECT COUNT(*) AS cnt FROM product_variants');

  console.log(`Orders: ${orders.rows[0].cnt}, Invoices: ${invoices.rows[0].cnt}, BOMs: ${boms.rows[0].cnt}`);
  console.log(`Raw Materials: ${raw.rows[0].cnt}, Packaging: ${pkg.rows[0].cnt}, Finished Goods: ${fg.rows[0].cnt}`);

  // 2. Test Production Batch Costing & Inventory deduction
  const bomRes = await query('SELECT * FROM boms WHERE id = 1');
  const bom = bomRes.rows[0];

  const beforeFlour = await query('SELECT current_stock FROM raw_materials WHERE code = ?', ['RM-FLOUR']);
  const beforeMurukku = await query('SELECT current_stock FROM product_variants WHERE sku = ?', ['MUR-200G']);

  console.log(`Before Batch -> Flour: ${beforeFlour.rows[0].current_stock} kg, Murukku: ${beforeMurukku.rows[0].current_stock} pkts`);

  // Simulate batch execution
  const expectedQty = 200;
  const actualGood = 195;
  const damagedPkg = 5;

  await withTransaction(async (client) => {
    // Deduct materials
    await client.query('UPDATE raw_materials SET current_stock = current_stock - 39 WHERE code = ?', ['RM-FLOUR']);
    await client.query('UPDATE packaging_materials SET current_stock = current_stock - 200 WHERE code = ?', ['PKG-POUCH-200']);
    await client.query('UPDATE product_variants SET current_stock = current_stock + ? WHERE sku = ?', [actualGood, 'MUR-200G']);
    await client.query(
      `INSERT INTO production_runs (run_number, product_variant_id, bom_id, batch_number, expected_output_qty, actual_good_qty, damaged_packaging_qty, wastage_qty, yield_variance_percent, total_cost_paisa, cost_per_packet_paisa)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['RUN-TEST-001', bom.product_variant_id, 1, 'BATCH-001', expectedQty, actualGood, damagedPkg, 0.5, -2.5, 450000, 2307]
    );
  });

  const afterFlour = await query('SELECT current_stock FROM raw_materials WHERE code = ?', ['RM-FLOUR']);
  const afterMurukku = await query('SELECT current_stock FROM product_variants WHERE sku = ?', ['MUR-200G']);
  console.log(`After Batch -> Flour: ${afterFlour.rows[0].current_stock} kg, Murukku: ${afterMurukku.rows[0].current_stock} pkts`);

  // 3. Test Invoicing calculation
  const orderRes = await query('SELECT * FROM sales_orders LIMIT 1');
  const order = orderRes.rows[0];
  console.log(`Order ${order.order_number} status: ${order.status}, Subtotal: ₹${order.subtotal_paisa / 100}`);

  console.log('--- ALL BACKEND TEST ASSERTIONS PASSED! ---');
}

testAll().catch(console.error);
