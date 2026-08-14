const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { getDb } = require('../db/init');
const { generateToken, requireAuth, auditLog } = require('../middleware/auth');

const router = express.Router();
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: '尝试次数过多，请稍后再试' }
});

function publicUser(user) {
    return {
        id: user.id,
        name: user.name,
        studentId: user.student_id,
        email: user.email,
        phone: user.phone,
        college: user.college,
        role: user.role,
        mustChangePassword: !!user.must_change_password
    };
}

function setSession(res, user) {
    const token = generateToken(user);
    res.cookie('club_session', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
        path: '/'
    });
}

router.post('/login', authLimiter, async (req, res) => {
    const account = String(req.body.account || req.body.studentId || '').trim();
    const password = String(req.body.password || '').trim();
    if (!account || !password) return res.status(400).json({ error: '请输入学号或邮箱及密码' });

    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE student_id = ? OR lower(email) = lower(?)').get(account, account);
    if (!user || user.account_status !== 'active' || !(await bcrypt.compare(password, user.password_hash))) {
        return res.status(401).json({ error: '账号或密码错误' });
    }
    db.prepare('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?').run(user.id);
    setSession(res, user);
    auditLog(user.id, 'login', '用户登录');
    res.json({ user: publicUser(user) });
});

router.post('/register', authLimiter, async (req, res) => {
    const { name, studentId, email, phone, password } = req.body;
    if (![name, studentId, email, phone, password].every(Boolean)) {
        return res.status(400).json({ error: '请填写姓名、学号、邮箱、电话和密码' });
    }
    if (String(password).length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        return res.status(400).json({ error: '密码至少 8 位，并同时包含字母和数字' });
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: '邮箱格式不正确' });
    if (!/^1\d{10}$/.test(String(phone))) return res.status(400).json({ error: '手机号格式不正确' });

    const db = getDb();
    if (db.prepare('SELECT id FROM users WHERE student_id = ? OR lower(email) = lower(?)').get(studentId, email)) {
        return res.status(409).json({ error: '学号或邮箱已注册' });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const result = db.prepare(
        'INSERT INTO users (name, student_id, email, phone, role, password_hash, password_changed_at) VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)'
    ).run(String(name).trim(), String(studentId).trim(), String(email).trim(), String(phone).trim(), 'member', passwordHash);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
    setSession(res, user);
    auditLog(user.id, 'register', '用户注册');
    res.status(201).json({ user: publicUser(user) });
});

router.post('/change-password', requireAuth, async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || String(newPassword).length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
        return res.status(400).json({ error: '新密码至少 8 位，并同时包含字母和数字' });
    }
    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!currentPassword || !(await bcrypt.compare(currentPassword, user.password_hash))) {
        return res.status(401).json({ error: '当前密码错误' });
    }
    const passwordHash = await bcrypt.hash(newPassword, 12);
    db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0, password_changed_at = CURRENT_TIMESTAMP WHERE id = ?').run(passwordHash, user.id);
    auditLog(user.id, 'change_password', '用户修改密码');
    res.json({ message: '密码已更新' });
});

router.post('/logout', (req, res) => {
    res.clearCookie('club_session', { path: '/' });
    res.json({ message: '已退出登录' });
});

router.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

module.exports = router;
