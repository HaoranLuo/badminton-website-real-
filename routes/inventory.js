// 物资路由

const express = require('express');
const { getDb } = require('../db/init');
const { requireAuth, requireAdmin, auditLog } = require('../middleware/auth');

const router = express.Router();

// GET /api/inventory - 物资列表（公开）
router.get('/', (req, res) => {
    const db = getDb();
    const items = db.prepare('SELECT * FROM inventory_items ORDER BY category, name').all();
    res.json({ items });
});

// POST /api/inventory - 添加物资 (admin)
router.post('/', requireAuth, requireAdmin, (req, res) => {
    const { name, category, quantity, unit, description } = req.body;

    if (!name) {
        return res.status(400).json({ error: '请填写物资名称' });
    }

    const db = getDb();
    const result = db.prepare(
        'INSERT INTO inventory_items (name, category, quantity, unit, description) VALUES (?, ?, ?, ?, ?)'
    ).run(name, category || '其他', quantity || 0, unit || '个', description || '');

    auditLog(req.user.id, 'create_inventory', '添加物资: ' + name);

    res.status(201).json({ id: result.lastInsertRowid, message: '物资添加成功' });
});

// PUT /api/inventory/:id - 编辑物资 (admin)
router.put('/:id', requireAuth, requireAdmin, (req, res) => {
    const { id } = req.params;
    const { name, category, quantity, unit, description } = req.body;

    const db = getDb();
    const item = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(id);
    if (!item) {
        return res.status(404).json({ error: '物资不存在' });
    }

    db.prepare(
        'UPDATE inventory_items SET name = ?, category = ?, quantity = ?, unit = ?, description = ? WHERE id = ?'
    ).run(
        name || item.name,
        category !== undefined ? category : item.category,
        quantity !== undefined ? quantity : item.quantity,
        unit !== undefined ? unit : item.unit,
        description !== undefined ? description : item.description,
        id
    );

    auditLog(req.user.id, 'update_inventory', '编辑物资: ' + (name || item.name));

    res.json({ message: '物资更新成功' });
});

// DELETE /api/inventory/:id - 删除物资 (admin)
router.delete('/:id', requireAuth, requireAdmin, (req, res) => {
    const { id } = req.params;

    const db = getDb();
    const item = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(id);
    if (!item) {
        return res.status(404).json({ error: '物资不存在' });
    }

    db.prepare('DELETE FROM inventory_items WHERE id = ?').run(id);
    auditLog(req.user.id, 'delete_inventory', '删除物资: ' + item.name);

    res.json({ message: '物资已删除' });
});

module.exports = router;
