const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const root = path.join(__dirname, '..');
const source = path.join(root, 'db', 'database.sqlite');
const backupDir = path.join(root, 'backups');
if (!fs.existsSync(source)) throw new Error('数据库尚未创建');
fs.mkdirSync(backupDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const target = path.join(backupDir, `database-${stamp}.sqlite`);
const db = new Database(source, { readonly: true });
db.backup(target).then(() => {
    db.close();
    console.log(`Backup created: ${target}`);
}).catch(err => {
    db.close();
    throw err;
});
