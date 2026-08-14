const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, '..', 'db', 'database.sqlite'));
const admin = db.prepare("SELECT id, student_id FROM users WHERE student_id = 'admin' AND role IN ('admin', 'president')").get();

if (!admin) {
    db.close();
    throw new Error('未找到 admin 管理员账号');
}

const temporaryPassword = `Bc!${crypto.randomBytes(12).toString('base64url')}`;
const hash = bcrypt.hashSync(temporaryPassword, 12);
const changedAt = new Date().toISOString();

const transaction = db.transaction(() => {
    db.prepare(`
        UPDATE users
        SET password_hash = ?, must_change_password = 1, password_changed_at = ?
        WHERE id = ?
    `).run(hash, changedAt, admin.id);
    db.prepare('INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)')
        .run(admin.id, 'admin_password_reset', '管理员密码已通过本地维护工具重置');
});

transaction();
db.close();

console.log(temporaryPassword);
