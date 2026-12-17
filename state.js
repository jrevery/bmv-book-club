const db = require('./db');

const getClosed = db.prepare("SELECT value FROM settings WHERE key = 'suggestions_closed'");
const setClosed = db.prepare(`
    INSERT INTO settings (key, value) VALUES ('suggestions_closed', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
`);

module.exports = {
    areSuggestionsClosed: () => getClosed.get()?.value === '1',
    setSuggestionsClosed: (closed) => setClosed.run(closed ? '1' : '0'),
};