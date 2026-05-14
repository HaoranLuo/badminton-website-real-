// 认证路由

const express = require('express');
const bcrypt = require('bcryptjs');
const { getDb } = require('../db/init');
const { generateToken, requireAuth } = require('../middleware/auth');

const router = express.Router();

// POST /api/auth/login
router.post('/login', (req, res) => {
    const { studentId, password } = req.body;

    if (!studentId || !password) {
        return res.status(400).json({ error: '请输入学号和密码' });
    }

    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE student_id = ?').get(studentId);

    if (!user) {
        return res.status(401).json({ error: '学号或密码错误' });
    }

    const valid = bcrypt.compareSync(password, user.password_hash);
    if (!valid) {
        return res.status(401).json({ error: '学号或密码错误' });
    }

    const token = generateToken(user);
    res.json({
        token,
        user: {
            id: user.id,
            name: user.name,
            studentId: user.student_id,
            email: user.email,
            phone: user.phone,
            college: user.college,
            role: user.role
        }
    });
});

// POST /api/auth/register
router.post('/register', (req, res) => {
    const { studentId, password, name, email, phone } = req.body;

    if (!studentId || !password || !name || !email || !phone) {
        return res.status(400).json({ error: '请填写所有必填项（姓名、学号、密码、邮箱、电话）' });
    }

    if (password.length < 4) {
        return res.status(400).json({ error: '密码至少4个字符' });
    }

    const db = getDb();

    const existing = db.prepare('SELECT id FROM users WHERE student_id = ?').get(studentId);
    if (existing) {
        return res.status(400).json({ error: '该学号已注册' });
    }

    const passwordHash = bcrypt.hashSync(password, 10);
    const result = db.prepare(
        'INSERT INTO users (name, student_id, email, phone, role, password_hash) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(name, studentId, email, phone, 'member', passwordHash);

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
    const token = generateToken(user);

    res.status(201).json({
        token,
        user: {
            id: user.id,
            name: user.name,
            studentId: user.student_id,
            email: user.email,
            phone: user.phone,
            college: user.college,
            role: user.role
        }
    });
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
});

module.exports = router;
