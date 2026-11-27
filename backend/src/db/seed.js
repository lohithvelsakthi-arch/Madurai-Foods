// Seed script for ERP SQLite database
import bcrypt from 'bcryptjs';
import { query, withTransaction } from './pool.js';
import { runMigrations } from './migrate.js';

export async function seedDatabase() {
  await runMigrations();

  // Check if users already exist
  const existingUsers = await query('SELECT COUNT(*) AS cnt FROM users');
  if (existingUsers.rows[0].cnt > 0) {
    return { skipped: true, message: 'Database already seeded' };
  }

  return withTransaction(async (client) => {
    // Get role IDs (created by migration)
    const roleRows = await query('SELECT id, name FROM roles');
    const roleMap = {};
    for (const row of roleRows.rows) { roleMap[row.name] = row.id; }

    // 1. Demo Users (password: Password@123)
    const passwordHash = await bcrypt.hash('Password@123', 10);
    const usersData = [
      ['Salesman A (Karthik)', 'salesman.a@maduraifoods.in', 'SALESMAN', '9840100001'],
      ['Salesman B (Senthil)', 'salesman.b@maduraifoods.in', 'SALESMAN', '9840100002'],
      ['Meenakshi Sundaram (Admin)', 'admin@maduraifoods.in', 'FACTORY_ADMIN', '9840100003'],
      ['Muruganandam (Supervisor)', 'supervisor@maduraifoods.in', 'PRODUCTION_SUPERVISOR', '9840100004'],
      ['Lakshmi Narayanan (Auditor)', 'auditor@maduraifoods.in', 'ACCOUNTANT_AUDITOR', '9840100005'],
      ['Rajagopalan (Owner)', 'owner@maduraifoods.in', 'OWNER', '9840100006']
    ];
    const userMap = {};
    for (const [name, email, roleName, phone] of usersData) {
      const res = await client.query(
        `INSERT INTO users (name, email, password_hash, role_id, phone) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [name, email, passwordHash, roleMap[roleName], phone]
      );
      userMap[email] = res.rows[0].id;
    }

    // 2. Customers
    await client.query(
      `INSERT INTO customers (code, name, customer_type, gstin, state, address, phone, email, assigned_salesman_id, credit_limit_paisa)
       VALUES
       ('CUST-001', 'Retailer A - Sri Amman Stores', 'RETAILER', '33AABCS1111A1Z1', 'Tamil Nadu', '14 Big Bazaar St, Tiruchirappalli', '9842111111', 'retailera@example.com', $1, 5000000),
       ('CUST-002', 'Distributor B - Kaveri Agencies', 'DISTRIBUTOR', '29AABCK2222B1Z2', 'Karnataka', '88 KR Market Road, Bengaluru', '9845222222', 'distributorb@example.com', $2, 20000000),
       ('CUST-003', 'Anandhi Supermart', 'RETAILER', '33AABCA3333C1Z3', 'Tamil Nadu', '22 Gandhi Road, Madurai', '9842333333', 'anandhi@example.com', $1, 7500000)`,
      [userMap['salesman.a@maduraifoods.in'], userMap['salesman.b@maduraifoods.in']]
    );

    // 3. Suppliers
    await client.query(
      `INSERT INTO suppliers (code, name, gstin, state, address, phone, email) VALUES
       ('SUP-001', 'Cauvery Agro Mills', '33AABCA9999K1Z1', 'Tamil Nadu', 'Thanjavur Main Road', '9443100001', 'sales@cauveryagro.in'),
       ('SUP-002', 'Kongu Oil & Spices', '33AABCK8888L1Z2', 'Tamil Nadu', 'Erode Market Yard', '9443100002', 'orders@konguoil.in'),
       ('SUP-003', 'Madurai PackTech', '33AABCM7777M1Z3', 'Tamil Nadu', 'Kappalur IE, Madurai', '9443100003', 'pack@maduraipack.in')`
    );

    // 4. Products & Variants
    const prodMurukku = await client.query(
      `INSERT INTO products (code, name, category, hsn_code, gst_rate_percent, description)
       VALUES ('PROD-MUR', 'Traditional Rice Murukku', 'Savouries', '19059020', 5.00, 'Authentic South Indian rice murukku') RETURNING id`
    );
    const prodMixture = await client.query(
      `INSERT INTO products (code, name, category, hsn_code, gst_rate_percent, description)
       VALUES ('PROD-MIX', 'Madras Spicy Mixture', 'Savouries', '19059020', 5.00, 'Crispy besan sev, boondi, peanuts and curry leaves') RETURNING id`
    );
    const varMurukku = await client.query(
      `INSERT INTO product_variants (product_id, sku, name, pack_size, pack_unit, stock_unit, selling_price_paisa, opening_stock, current_stock, reorder_level)
       VALUES ($1, 'MUR-200G', 'Murukku 200 g', 200, 'g', 'packets', 5000, 50, 50, 30) RETURNING id`,
      [prodMurukku.rows[0].id]
    );
    const varMixture = await client.query(
      `INSERT INTO product_variants (product_id, sku, name, pack_size, pack_unit, stock_unit, selling_price_paisa, opening_stock, current_stock, reorder_level)
       VALUES ($1, 'MIX-250G', 'Madras Mixture 250 g', 250, 'g', 'packets', 6500, 40, 40, 25) RETURNING id`,
      [prodMixture.rows[0].id]
    );

    // 5. Raw Materials
    const rmFlour = await client.query(
      `INSERT INTO raw_materials (code, name, unit, opening_stock, current_stock, weighted_avg_rate_paisa, reorder_level)
       VALUES ('RM-FLOUR', 'Rice & Urad Flour', 'kg', 100, 100, 4200, 30) RETURNING id`
    );
    const rmOil = await client.query(
      `INSERT INTO raw_materials (code, name, unit, opening_stock, current_stock, weighted_avg_rate_paisa, reorder_level)
       VALUES ('RM-OIL', 'Cooking Oil', 'L', 30, 30, 14000, 15) RETURNING id`
    );
    const rmSpice = await client.query(
      `INSERT INTO raw_materials (code, name, unit, opening_stock, current_stock, weighted_avg_rate_paisa, reorder_level)
       VALUES ('RM-SPICE', 'Salt and Spice Mix', 'kg', 5, 5, 20000, 2) RETURNING id`
    );
    const rmBesan = await client.query(
      `INSERT INTO raw_materials (code, name, unit, opening_stock, current_stock, weighted_avg_rate_paisa, reorder_level)
       VALUES ('RM-BESAN', 'Gram Flour (Besan)', 'kg', 60, 60, 7500, 20) RETURNING id`
    );

    // 6. Packaging Materials
    const pkgPouch200 = await client.query(
      `INSERT INTO packaging_materials (code, name, unit, opening_stock, current_stock, weighted_avg_rate_paisa, reorder_level)
       VALUES ('PKG-POUCH-200', '200 g Pouch', 'pieces', 500, 500, 250, 150) RETURNING id`
    );
    const pkgPouch250 = await client.query(
      `INSERT INTO packaging_materials (code, name, unit, opening_stock, current_stock, weighted_avg_rate_paisa, reorder_level)
       VALUES ('PKG-POUCH-250', '250 g Pouch', 'pieces', 300, 300, 300, 100) RETURNING id`
    );
    const pkgCarton = await client.query(
      `INSERT INTO packaging_materials (code, name, unit, opening_stock, current_stock, weighted_avg_rate_paisa, reorder_level)
       VALUES ('PKG-CARTON', 'Carton Box (20-pack)', 'pieces', 30, 30, 1500, 10) RETURNING id`
    );

    // 7. BOMs
    const bomMurukku = await client.query(
      `INSERT INTO boms (product_variant_id, version, expected_output_qty, output_unit, notes)
       VALUES ($1, 1, 200, 'packets', 'Standard 200-packet batch BOM for Murukku 200 g') RETURNING id`,
      [varMurukku.rows[0].id]
    );
    await client.query(
      `INSERT INTO bom_items (bom_id, material_type, raw_material_id, packaging_material_id, quantity, unit, packaging_role) VALUES
       ($1, 'RAW_MATERIAL', $2, NULL, 40, 'kg', NULL),
       ($1, 'RAW_MATERIAL', $3, NULL, 10, 'L', NULL),
       ($1, 'RAW_MATERIAL', $4, NULL, 1.2, 'kg', NULL),
       ($1, 'PACKAGING', NULL, $5, 200, 'pieces', 'PRIMARY'),
       ($1, 'PACKAGING', NULL, $6, 10, 'pieces', 'CARTON')`,
      [bomMurukku.rows[0].id, rmFlour.rows[0].id, rmOil.rows[0].id, rmSpice.rows[0].id, pkgPouch200.rows[0].id, pkgCarton.rows[0].id]
    );

    const bomMixture = await client.query(
      `INSERT INTO boms (product_variant_id, version, expected_output_qty, output_unit, notes)
       VALUES ($1, 1, 160, 'packets', 'Standard 160-packet batch BOM for Mixture 250 g') RETURNING id`,
      [varMixture.rows[0].id]
    );
    await client.query(
      `INSERT INTO bom_items (bom_id, material_type, raw_material_id, packaging_material_id, quantity, unit, packaging_role) VALUES
       ($1, 'RAW_MATERIAL', $2, NULL, 30, 'kg', NULL),
       ($1, 'RAW_MATERIAL', $3, NULL, 12, 'L', NULL),
       ($1, 'RAW_MATERIAL', $4, NULL, 2, 'kg', NULL),
       ($1, 'PACKAGING', NULL, $5, 160, 'pieces', 'PRIMARY'),
       ($1, 'PACKAGING', NULL, $6, 8, 'pieces', 'CARTON')`,
      [bomMixture.rows[0].id, rmBesan.rows[0].id, rmOil.rows[0].id, rmSpice.rows[0].id, pkgPouch250.rows[0].id, pkgCarton.rows[0].id]
    );

    // 8. Opening Inventory Movements (using actual DB schema columns)
    const openingEntries = [
      ['RAW_MATERIAL', rmFlour.rows[0].id, 100, 'kg'],
      ['RAW_MATERIAL', rmOil.rows[0].id, 30, 'L'],
      ['RAW_MATERIAL', rmSpice.rows[0].id, 5, 'kg'],
      ['RAW_MATERIAL', rmBesan.rows[0].id, 60, 'kg'],
      ['PACKAGING', pkgPouch200.rows[0].id, 500, 'pieces'],
      ['PACKAGING', pkgPouch250.rows[0].id, 300, 'pieces'],
      ['PACKAGING', pkgCarton.rows[0].id, 30, 'pieces'],
      ['FINISHED', varMurukku.rows[0].id, 50, 'packets'],
      ['FINISHED', varMixture.rows[0].id, 40, 'packets']
    ];
    for (const [matType, matId, qty, unit] of openingEntries) {
      await client.query(
        `INSERT INTO inventory_movements (material_type, material_id, movement_type, quantity, unit)
         VALUES ($1, $2, 'OPENING', $3, $4)`,
        [matType, matId, qty, unit]
      );
    }

    return { skipped: false, message: 'Seeded all core data successfully' };
  });
}

// Only run standalone
const isMain = process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('src/db/seed.js');
if (isMain) {
  seedDatabase()
    .then((res) => { console.log(res.message); process.exit(0); })
    .catch((err) => { console.error('Seed failed:', err); process.exit(1); });
}
