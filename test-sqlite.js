const Database = require('better-sqlite3');
const db = new Database(':memory:');
db.exec('CREATE TABLE test (id INTEGER PRIMARY KEY AUTOINCREMENT, val TEXT);');
const info = db.prepare('INSERT INTO test (val) VALUES (?)').run('hello');
const count = db.prepare('SELECT COUNT(*) as count FROM test').get();

console.log('lastInsertRowid type:', typeof info.lastInsertRowid);
console.log('lastInsertRowid val:', info.lastInsertRowid);
console.log('count type:', typeof count.count);
console.log('count val:', count.count);

try {
    JSON.stringify(info);
    console.log('JSON stringify info: success');
} catch (e) {
    console.log('JSON stringify info Error:', e.message);
}

try {
    JSON.stringify(count);
    console.log('JSON stringify count: success');
} catch (e) {
    console.log('JSON stringify count Error:', e.message);
}
