// src/db/pool.js
import sqlite3 from 'sqlite3';
import path from 'path';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '..', '..');

let dbInstance = null;

export async function getPool() {
  if (dbInstance) return dbInstance;
  const dbPath = path.resolve(backendDir, 'erp.db');
  dbInstance = new sqlite3.Database(dbPath, sqlite3.OPEN_READWRITE | sqlite3.OPEN_CREATE);
  // Enable foreign key constraints
  await new Promise((resolve, reject) => {
    dbInstance.run('PRAGMA foreign_keys = ON', err => (err ? reject(err) : resolve()));
  });
  return dbInstance;
}

export async function query(sql, params = []) {
  const db = await getPool();
  // Normalize PostgreSQL $1, $2 placeholders to ? for SQLite when params is an array
  const normalizedSql = Array.isArray(params) ? sql.replace(/\$\d+/g, '?') : sql;
  const rows = await new Promise((resolve, reject) => {
    db.all(normalizedSql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
  });
  return { rows, rowCount: rows.length };
}

export async function run(sql, params = []) {
  const db = await getPool();
  const normalizedSql = Array.isArray(params) ? sql.replace(/\$\d+/g, '?') : sql;
  const result = await new Promise((resolve, reject) => {
    db.run(normalizedSql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
  return result;
}

export async function withTransaction(callback) {
  const db = await getPool();
  try {
    await new Promise((res, rej) => db.exec('BEGIN', err => (err ? rej(err) : res())));
    const result = await callback({ query, run });
    await new Promise((res, rej) => db.exec('COMMIT', err => (err ? rej(err) : res())));
    return result;
  } catch (err) {
    await new Promise((res, rej) => db.exec('ROLLBACK', err2 => (err2 ? rej(err2) : res())));
    throw err;
  }
}

export function getMigrationSqlPath() {
  return path.join(backendDir, 'src', 'db', 'migrations', '001_init.sql');
}
