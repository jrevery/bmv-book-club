const path = require('node:path');
const Database = require('better-sqlite3');
 
const db = new Database(path.join(__dirname, 'books.db'));
 
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
 
db.exec(`
    CREATE TABLE IF NOT EXISTS suggestions (
        id      INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL UNIQUE,
        title   TEXT NOT NULL DEFAULT 'Untitled',
        link    TEXT NOT NULL
    );
 
    CREATE TABLE IF NOT EXISTS votes (
        voter_id      TEXT NOT NULL,
        suggestion_id INTEGER NOT NULL,
        value         INTEGER NOT NULL,
        PRIMARY KEY (voter_id, suggestion_id),
        FOREIGN KEY (suggestion_id) REFERENCES suggestions(id) ON DELETE CASCADE
    );
 
    CREATE TABLE IF NOT EXISTS winners (
        id      INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        date    TEXT NOT NULL,
        link    TEXT NOT NULL
    );
 
    CREATE TABLE IF NOT EXISTS settings (
        key   TEXT PRIMARY KEY,
        value TEXT NOT NULL
    );
`);
 
// Migrate databases created before titles existed.
const columns = db.prepare('PRAGMA table_info(suggestions)').all();
if (!columns.some((c) => c.name === 'title')) {
    db.exec("ALTER TABLE suggestions ADD COLUMN title TEXT NOT NULL DEFAULT 'Untitled'");
}
 
module.exports = db;
 