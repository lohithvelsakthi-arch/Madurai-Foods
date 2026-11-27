import fs from 'fs';
import { getPool, getMigrationSqlPath } from './pool.js';

export async function runMigrations() {
  const sql = fs.readFileSync(getMigrationSqlPath(), 'utf8');
  const db = await getPool();
  // Execute the full migration script (may contain multiple statements)
  await new Promise((resolve, reject) => {
    db.exec(sql, (err) => (err ? reject(err) : resolve()));
  });
}

if (process.argv[1] && process.argv[1].endsWith('migrate.js')) {
  runMigrations()
    .then(() => {
      console.log('Database migrations applied successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
