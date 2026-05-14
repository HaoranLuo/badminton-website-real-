// 入社申请路由

const express = require('express');
const { getDb } = require('../db/init');
const { requireAuth, requireAdmin, auditLog } = require('../middleware/auth');

const router = express.Router();

// POST /api/applications - 提交入社申请（无需登录）
router.post('/', (req, res) => {
    const { name, studentId, email, phone, message } = req.body;

    if (!name || !studentId || !email || !phone) {
        return res.status(400).json({ error: '请填写所有必填项（姓名、学号、邮箱、电话）' });
    }

    const db = getDb();
    const result = db.prepare(
        'INSERT INTO join_applications (name, student_id, email, phone, message) VALUES (?, ?, ?, ?, ?)'
    ).run(name, studentId, email, phone, message || '');

    res.status(201).json({ id: result.lastInsertRowid, message: '申请已提交' });
});

// GET /api/applications - 查看申请列表 (admin)
router.get('/', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();
    const applications = db.prepare(
        'SELECT * FROM join_applications ORDER BY created_at DESC'
    ).all();
    res.json({ applications });
});

// PUT /api/applications/:id - 更新申请状态 (admin)
router.put('/:id', requireAuth, requireAdmin, (req, res) => {
    const { id } = req.params;
    const { status } = req.body;

    if (!['pending', 'approved', 'rejected'].includes(status)) {
        return res.status(400).json({ error: '无效的状态值' });
    }

    const db = getDb();
    const app = db.prepare('SELECT * FROM join_applications WHERE id = ?').get(id);
    if (!app) {
        return res.status(404).json({ error: '申请不存在' });
    }
    db.prepare('UPDATE join_applications SET status = ? WHERE id = ?').run(status, id);
    auditLog(req.user.id, 'update_application', '更新入社申请: ' + app.name + ' -> ' + status);
    res.json({ message: '状态更新成功' });
});

module.exports = router;
