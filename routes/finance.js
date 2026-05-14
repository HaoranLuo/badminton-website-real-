// 财务路由

const express = require('express');
const { getDb } = require('../db/init');
const { requireAuth, requireAdmin, auditLog } = require('../middleware/auth');

const router = express.Router();

// GET /api/finance - 公开财务记录
router.get('/', (req, res) => {
    const db = getDb();
    const records = db.prepare(
        'SELECT * FROM finance_records WHERE is_public = 1 ORDER BY record_date DESC, created_at DESC'
    ).all();
    res.json({ records });
});

// GET /api/finance/all - 全部财务 (admin)
router.get('/all', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();
    const records = db.prepare(
        'SELECT * FROM finance_records ORDER BY record_date DESC, created_at DESC'
    ).all();
    res.json({ records });
});

// POST /api/finance - 添加财务记录 (admin)
router.post('/', requireAuth, requireAdmin, (req, res) => {
    const { type, amount, description, isPublic, recordDate } = req.body;

    if (!type || !amount || !description) {
        return res.status(400).json({ error: '请填写类型、金额和描述' });
    }

    if (!['income', 'expense'].includes(type)) {
        return res.status(400).json({ error: '类型必须是 income 或 expense' });
    }

    const db = getDb();
    const result = db.prepare(
        'INSERT INTO finance_records (type, amount, description, is_public, record_date, created_by) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(type, amount, description, isPublic !== undefined ? (isPublic ? 1 : 0) : 1, recordDate || new Date().toISOString().slice(0, 10), req.user.id);

    auditLog(req.user.id, 'create_finance', '添加财务记录: ' + description + ' ¥' + amount);

    res.status(201).json({ id: result.lastInsertRowid, message: '记录添加成功' });
});

// PUT /api/finance/:id - 编辑财务记录 (admin)
router.put('/:id', requireAuth, requireAdmin, (req, res) => {
    const { id } = req.params;
    const { type, amount, description, isPublic, recordDate } = req.body;

    const db = getDb();
    const record = db.prepare('SELECT * FROM finance_records WHERE id = ?').get(id);
    if (!record) {
        return res.status(404).json({ error: '记录不存在' });
    }

    db.prepare(
        'UPDATE finance_records SET type = ?, amount = ?, description = ?, is_public = ?, record_date = ? WHERE id = ?'
    ).run(
        type || record.type,
        amount !== undefined ? amount : record.amount,
        description || record.description,
        isPublic !== undefined ? (isPublic ? 1 : 0) : record.is_public,
        recordDate || record.record_date,
        id
    );

    auditLog(req.user.id, 'update_finance', '编辑财务记录 #' + id);

    res.json({ message: '记录更新成功' });
});

// DELETE /api/finance/:id - 删除财务记录 (admin)
router.delete('/:id', requireAuth, requireAdmin, (req, res) => {
    const { id } = req.params;

    const db = getDb();
    const record = db.prepare('SELECT * FROM finance_records WHERE id = ?').get(id);
    if (!record) {
        return res.status(404).json({ error: '记录不存在' });
    }

    db.prepare('DELETE FROM finance_records WHERE id = ?').run(id);
    auditLog(req.user.id, 'delete_finance', '删除财务记录: ' + record.description);

    res.json({ message: '记录已删除' });
});

module.exports = router;
