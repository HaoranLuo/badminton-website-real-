// 报名路由

const express = require('express');
const { getDb } = require('../db/init');
const { requireAuth, requireAdmin, auditLog } = require('../middleware/auth');

const router = express.Router();

// GET /api/registrations - 获取所有报名记录 (admin)
router.get('/', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();
    const registrations = db.prepare(`
        SELECT r.*, u.name as user_name, u.student_id, u.college,
               eg.name as group_name, e.title as event_title
        FROM registrations r
        JOIN users u ON r.user_id = u.id
        JOIN event_groups eg ON r.group_id = eg.id
        JOIN events e ON eg.event_id = e.id
        ORDER BY r.created_at DESC
    `).all();

    res.json({ registrations });
});

// GET /api/registrations/mine - 获取我的报名
router.get('/mine', requireAuth, (req, res) => {
    const db = getDb();
    const registrations = db.prepare(`
        SELECT r.*, eg.name as group_name, e.title as event_title, e.status as event_status
        FROM registrations r
        JOIN event_groups eg ON r.group_id = eg.id
        JOIN events e ON eg.event_id = e.id
        WHERE r.user_id = ?
        ORDER BY r.created_at DESC
    `).all(req.user.id);

    res.json({ registrations });
});

// POST /api/registrations - 报名
router.post('/', requireAuth, (req, res) => {
    const { groupId } = req.body;
    const userId = req.user.id;
    const db = getDb();

    if (!groupId) {
        return res.status(400).json({ error: '请指定分组' });
    }

    // 检查分组是否存在，以及活动是否接受报名
    const group = db.prepare(`
        SELECT eg.*, e.status as event_status, e.title as event_title
        FROM event_groups eg
        JOIN events e ON eg.event_id = e.id
        WHERE eg.id = ?
    `).get(groupId);

    if (!group) {
        return res.status(404).json({ error: '分组不存在' });
    }

    if (group.event_status === 'ended') {
        return res.status(400).json({ error: '活动已结束' });
    }

    // 检查重复报名（同组）
    const existingReg = db.prepare('SELECT id FROM registrations WHERE user_id = ? AND group_id = ?').get(userId, groupId);
    if (existingReg) {
        return res.status(400).json({ error: '您已报名该分组' });
    }

    // 检查同一活动的其他分组
    const otherReg = db.prepare(`
        SELECT r.id FROM registrations r
        JOIN event_groups eg ON r.group_id = eg.id
        WHERE r.user_id = ? AND eg.event_id = ? AND r.group_id != ?
    `).get(userId, group.event_id, groupId);
    if (otherReg) {
        return res.status(400).json({ error: '您已报名该活动的其他分组，每个活动只能报一个分组' });
    }

    // 检查容量
    const count = db.prepare('SELECT COUNT(*) as count FROM registrations WHERE group_id = ?').get(groupId);
    if (count.count >= group.capacity) {
        return res.status(400).json({ error: '该分组已满' });
    }

    let result;
    try {
        result = db.prepare('INSERT INTO registrations (user_id, group_id) VALUES (?, ?)').run(userId, groupId);
    } catch (e) {
        if (e.message && e.message.includes('UNIQUE')) {
            return res.status(400).json({ error: '您已报名过该分组' });
        }
        throw e;
    }
    auditLog(userId, 'register', '报名活动 "' + group.event_title + '" 分组 "' + group.name + '"');

    res.status(201).json({ id: result.lastInsertRowid, message: '报名成功' });
});

// DELETE /api/registrations/:id - 取消报名 (admin)
router.delete('/:id', requireAuth, requireAdmin, (req, res) => {
    const { id } = req.params;
    const db = getDb();

    const reg = db.prepare('SELECT * FROM registrations WHERE id = ?').get(id);
    if (!reg) {
        return res.status(404).json({ error: '报名记录不存在' });
    }

    db.prepare('DELETE FROM registrations WHERE id = ?').run(id);
    auditLog(req.user.id, 'cancel_registration', '取消报名记录 #' + id);

    res.json({ message: '已取消报名' });
});

module.exports = router;
