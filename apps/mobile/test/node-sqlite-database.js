// SqlDatabase over Node's built-in node:sqlite (synchronous), for tests: real SQLite, no native module.
const { DatabaseSync } = require('node:sqlite');

function openNodeDatabase() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  let chain = Promise.resolve();
  const base = {
    exec: async (sql) => void db.exec(sql),
    run: async (sql, params = []) => {
      const r = db.prepare(sql).run(...params);
      return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
    },
    all: async (sql, params = []) =>
      db
        .prepare(sql)
        .all(...params)
        .map((row) => ({ ...row })),
    first: async (sql, params = []) => {
      const row = db.prepare(sql).get(...params);
      return row ? { ...row } : null;
    },
  };
  const self = {
    ...base,
    // Exclusive like expo's: transactions queue behind each other.
    transaction(fn) {
      const run = chain.then(async () => {
        db.exec('BEGIN IMMEDIATE');
        const tx = { ...base, transaction: (inner) => inner(tx) };
        try {
          const out = await fn(tx);
          db.exec('COMMIT');
          return out;
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      });
      chain = run.catch(() => undefined);
      return run;
    },
  };
  return self;
}

module.exports = { openNodeDatabase };
