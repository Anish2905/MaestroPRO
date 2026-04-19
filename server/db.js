import { createClient } from '@libsql/client';
import dotenv from 'dotenv';

dotenv.config();

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;

if (!url) {
  console.error("TURSO_DATABASE_URL is missing in environment variables.");
}

export const db = createClient({
  url: url || 'libsql://dummy-url',
  authToken: authToken || 'dummy-token',
});

// ── Query Helpers ───────────────────────────────────────────

/** Run SELECT and return array of objects */
export async function queryAll(sql, args = []) {
  try {
    const rs = await db.execute({ sql, args });
    return rs.rows;
  } catch (err) {
    console.error('Query error:', err.message, sql.substring(0, 80));
    return [];
  }
}

/** Run SELECT and return first row or null */
export async function queryOne(sql, args = []) {
  const rows = await queryAll(sql, args);
  return rows.length > 0 ? rows[0] : null;
}

/** Run INSERT/UPDATE/DELETE and return { changes, lastInsertRowid } */
export async function runSql(sql, args = []) {
  try {
    const rs = await db.execute({ sql, args });
    return {
      changes: rs.rowsAffected,
      lastInsertRowid: rs.lastInsertRowid ? Number(rs.lastInsertRowid) : 0
    };
  } catch (err) {
    console.error('Run error:', err.message, sql.substring(0, 80));
    throw err;
  }
}

/** Run multiple statements in a transaction */
export async function runTransaction(statements) {
  try {
    const tx = await db.transaction('write');
    const results = [];
    for (const { sql, args } of statements) {
      const rs = await tx.execute({ sql, args: args || [] });
      results.push({
        changes: rs.rowsAffected,
        lastInsertRowid: rs.lastInsertRowid ? Number(rs.lastInsertRowid) : 0,
        rows: rs.rows
      });
    }
    await tx.commit();
    return results;
  } catch (err) {
    console.error('Transaction error:', err.message);
    throw err;
  }
}

/** Write to audit_log */
export async function audit(action, table, id, oldV, newV, remarks) {
  try {
    await runSql(
      `INSERT INTO audit_log (action_type, table_affected, record_id, old_value, new_value, remarks)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        action, table, id,
        oldV ? JSON.stringify(oldV) : null,
        newV ? JSON.stringify(newV) : null,
        remarks || null
      ]
    );
  } catch (e) {
    console.error('Audit error:', e.message);
  }
}

// ── Schema Initialization ───────────────────────────────────

export async function initDatabase() {
  const stmts = [
    // Company
    `CREATE TABLE IF NOT EXISTS company (
      company_id INTEGER PRIMARY KEY DEFAULT 1, name TEXT NOT NULL DEFAULT 'Maestro Engineering Works',
      address TEXT, gstin TEXT, phone TEXT, email TEXT,
      state TEXT NOT NULL DEFAULT 'West Bengal', state_code TEXT NOT NULL DEFAULT '19',
      bank_name TEXT, bank_account TEXT, bank_ifsc TEXT,
      fy_start TEXT NOT NULL DEFAULT '2025-04-01', invoice_prefix TEXT NOT NULL DEFAULT 'INV',
      invoice_seq INTEGER NOT NULL DEFAULT 1, terms TEXT, logo_base64 TEXT,
      app_pin TEXT DEFAULT '1234', negative_stock_mode TEXT DEFAULT 'warn' CHECK(negative_stock_mode IN ('warn','block')),
      updated_at TEXT DEFAULT (datetime('now'))
    )`,

    // Parties
    `CREATE TABLE IF NOT EXISTS parties (
      party_id INTEGER PRIMARY KEY AUTOINCREMENT, party_name TEXT NOT NULL,
      party_type TEXT CHECK(party_type IN ('Vendor','Customer','Both')) NOT NULL,
      gstin TEXT, state TEXT, state_code TEXT, phone TEXT, address TEXT, notes TEXT,
      opening_balance INTEGER DEFAULT 0, credit_limit INTEGER DEFAULT 0,
      is_deleted INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
    )`,

    // Items
    `CREATE TABLE IF NOT EXISTS items (
      item_id INTEGER PRIMARY KEY AUTOINCREMENT, item_name TEXT NOT NULL,
      hsn_code TEXT, unit TEXT NOT NULL DEFAULT 'PCS',
      purchase_rate INTEGER NOT NULL DEFAULT 0, sale_rate INTEGER NOT NULL DEFAULT 0,
      gst_rate INTEGER NOT NULL DEFAULT 18, stock_qty INTEGER NOT NULL DEFAULT 0,
      low_stock_threshold INTEGER DEFAULT 0, is_service INTEGER DEFAULT 0,
      is_deleted INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
    )`,

    // Invoices
    `CREATE TABLE IF NOT EXISTS invoices (
      invoice_id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_number TEXT NOT NULL UNIQUE,
      party_id INTEGER NOT NULL REFERENCES parties(party_id),
      invoice_date TEXT NOT NULL,
      invoice_type TEXT CHECK(invoice_type IN ('Sale','Purchase')) NOT NULL,
      supply_type TEXT CHECK(supply_type IN ('Intra','Inter')) NOT NULL DEFAULT 'Intra',
      place_of_supply TEXT,
      subtotal INTEGER NOT NULL DEFAULT 0,
      total_cgst INTEGER NOT NULL DEFAULT 0, total_sgst INTEGER NOT NULL DEFAULT 0,
      total_igst INTEGER NOT NULL DEFAULT 0, round_off INTEGER NOT NULL DEFAULT 0,
      total_amount INTEGER NOT NULL DEFAULT 0, amount_in_words TEXT,
      status TEXT CHECK(status IN ('Draft','Confirmed','Cancelled')) DEFAULT 'Draft',
      remarks TEXT, is_deleted INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
    )`,

    // Invoice line items
    `CREATE TABLE IF NOT EXISTS invoice_items (
      item_line_id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL REFERENCES invoices(invoice_id),
      item_id INTEGER REFERENCES items(item_id),
      description TEXT NOT NULL, hsn_code TEXT,
      qty INTEGER NOT NULL, unit TEXT NOT NULL DEFAULT 'PCS',
      rate INTEGER NOT NULL,
      discount_type TEXT CHECK(discount_type IN ('percent','flat')) DEFAULT 'percent',
      discount_value INTEGER NOT NULL DEFAULT 0,
      taxable_amount INTEGER NOT NULL DEFAULT 0, gst_rate INTEGER NOT NULL DEFAULT 18,
      cgst_amount INTEGER NOT NULL DEFAULT 0, sgst_amount INTEGER NOT NULL DEFAULT 0,
      igst_amount INTEGER NOT NULL DEFAULT 0, line_total INTEGER NOT NULL DEFAULT 0
    )`,

    // Transactions
    `CREATE TABLE IF NOT EXISTS transactions (
      txn_id INTEGER PRIMARY KEY AUTOINCREMENT, txn_date TEXT NOT NULL,
      txn_type TEXT CHECK(txn_type IN ('Payment Made','Receipt','Expense','Salary')) NOT NULL,
      category TEXT NOT NULL, party_id INTEGER REFERENCES parties(party_id),
      linked_invoice_id INTEGER REFERENCES invoices(invoice_id),
      amount INTEGER NOT NULL, remarks TEXT,
      is_manual_override INTEGER DEFAULT 0, is_deleted INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
    )`,

    // Balance overrides
    `CREATE TABLE IF NOT EXISTS balance_overrides (
      override_id INTEGER PRIMARY KEY AUTOINCREMENT,
      party_id INTEGER NOT NULL REFERENCES parties(party_id),
      override_amount INTEGER NOT NULL, reason TEXT NOT NULL,
      is_deleted INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    )`,

    // Audit log
    `CREATE TABLE IF NOT EXISTS audit_log (
      log_id INTEGER PRIMARY KEY AUTOINCREMENT, action_type TEXT NOT NULL,
      table_affected TEXT NOT NULL, record_id INTEGER,
      old_value TEXT, new_value TEXT, remarks TEXT,
      changed_at TEXT DEFAULT (datetime('now'))
    )`,

    // Indexes
    `CREATE INDEX IF NOT EXISTS idx_parties_deleted ON parties(is_deleted)`,
    `CREATE INDEX IF NOT EXISTS idx_invoices_party ON invoices(party_id)`,
    `CREATE INDEX IF NOT EXISTS idx_invoices_date ON invoices(invoice_date)`,
    `CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status)`,
    `CREATE INDEX IF NOT EXISTS idx_invoices_type ON invoices(invoice_type)`,
    `CREATE INDEX IF NOT EXISTS idx_invoices_deleted ON invoices(is_deleted)`,
    `CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items(invoice_id)`,
    `CREATE INDEX IF NOT EXISTS idx_items_deleted ON items(is_deleted)`,
    `CREATE INDEX IF NOT EXISTS idx_transactions_party ON transactions(party_id)`,
    `CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(txn_date)`,
    `CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(txn_type)`,
    `CREATE INDEX IF NOT EXISTS idx_transactions_deleted ON transactions(is_deleted)`,
    `CREATE INDEX IF NOT EXISTS idx_balance_overrides_party ON balance_overrides(party_id)`,
    `CREATE INDEX IF NOT EXISTS idx_audit_table ON audit_log(table_affected, record_id)`,

    // Default company row
    `INSERT OR IGNORE INTO company (company_id, name, state, state_code) VALUES (1, 'Maestro Engineering Works', 'West Bengal', '19')`
  ];

  try {
    for (const stmt of stmts) {
      await db.execute(stmt);
    }
    console.log("✓ Database schema applied successfully.");
  } catch (err) {
    console.error("✗ Failed to initialize database schema:", err);
  }
}
