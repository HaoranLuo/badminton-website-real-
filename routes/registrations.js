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
        WHERE r.status = 'confirmed'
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
        WHERE r.user_id = ? AND r.status = 'confirmed'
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

    const registerTransaction = db.transaction((uid, gid) => {
        // 检查分组是否存在，以及活动是否接受报名
        const group = db.prepare(`
            SELECT eg.*, e.status as event_status, e.title as event_title,
                   e.registration_opens_at, e.registration_closes_at, e.cancellation_closes_at
            FROM event_groups eg
            JOIN events e ON eg.event_id = e.id
            WHERE eg.id = ?
        `).get(gid);

        if (!group) throw new Error('NOT_FOUND');
        if (group.event_status !== 'open') throw new Error('ENDED');
        const now = Date.now();
        if (group.registration_opens_at && now < new Date(group.registration_opens_at).getTime()) throw new Error('NOT_OPEN');
        if (group.registration_closes_at && now > new Date(group.registration_closes_at).getTime()) throw new Error('CLOSED');

        // 检查重复报名（同组）
        const existingReg = db.prepare("SELECT id FROM registrations WHERE user_id = ? AND group_id = ? AND status = 'confirmed'").get(uid, gid);
        if (existingReg) throw new Error('ALREADY_REGISTERED_GROUP');

        // 检查同一活动的其他分组
        const otherReg = db.prepare(`
            SELECT r.id FROM registrations r
            JOIN event_groups eg ON r.group_id = eg.id
            WHERE r.user_id = ? AND eg.event_id = ? AND r.group_id != ? AND r.status = 'confirmed'
        `).get(uid, group.event_id, gid);
        if (otherReg) throw new Error('ALREADY_REGISTERED_OTHER');

        // 检查容量（并发防超卖核心）
        const count = db.prepare("SELECT COUNT(*) as count FROM registrations WHERE group_id = ? AND status = 'confirmed'").get(gid);
        if (count.count >= group.capacity) throw new Error('FULL');

        const result = db.prepare('INSERT INTO registrations (user_id, group_id) VALUES (?, ?)').run(uid, gid);
        return { result, group };
    });

    try {
        // 事务内同步执行所有读取和写入操作，利用 SQLite 的锁机制杜绝超卖
        const { result, group } = registerTransaction(userId, groupId);
        auditLog(userId, 'register', '报名活动 "' + group.event_title + '" 分组 "' + group.name + '"');
        res.status(201).json({ id: result.lastInsertRowid, message: '报名成功' });
    } catch (e) {
        if (e.message === 'NOT_FOUND') return res.status(404).json({ error: '分组不存在' });
        if (e.message === 'ENDED') return res.status(400).json({ error: '活动已结束' });
        if (e.message === 'NOT_OPEN') return res.status(400).json({ error: '报名尚未开始' });
        if (e.message === 'CLOSED') return res.status(400).json({ error: '报名已截止' });
        if (e.message === 'ALREADY_REGISTERED_GROUP') return res.status(400).json({ error: '您已报名该分组' });
        if (e.message === 'ALREADY_REGISTERED_OTHER') return res.status(400).json({ error: '您已报名该活动的其他分组，每个活动只能报一个分组' });
        if (e.message === 'FULL') return res.status(400).json({ error: '该分组已满' });

        if (e.message && e.message.includes('UNIQUE')) {
            return res.status(400).json({ error: '您已报名过该分组' });
        }
        console.error('Registration Error:', e);
        res.status(500).json({ error: '报名处理失败' });
    }
});

// DELETE /api/registrations/:id - 用户取消自己的报名，管理员可代为取消
router.delete('/:id', requireAuth, (req, res) => {
    const { id } = req.params;
    const db = getDb();

    const reg = db.prepare(`
        SELECT r.*, e.cancellation_closes_at, e.title as event_title
        FROM registrations r
        JOIN event_groups eg ON eg.id = r.group_id
        JOIN events e ON e.id = eg.event_id
        WHERE r.id = ? AND r.status = 'confirmed'
    `).get(id);
    if (!reg) {
        return res.status(404).json({ error: '报名记录不存在' });
    }

    const isAdmin = req.user.role === 'admin' || req.user.role === 'president';
    if (reg.user_id !== req.user.id && !isAdmin) return res.status(403).json({ error: '只能取消自己的报名' });
    if (!isAdmin && reg.cancellation_closes_at && Date.now() > new Date(reg.cancellation_closes_at).getTime()) {
        return res.status(400).json({ error: '已超过取消报名截止时间，请联系管理员' });
    }

    db.prepare("UPDATE registrations SET status = 'cancelled', cancelled_at = CURRENT_TIMESTAMP WHERE id = ?").run(id);
    auditLog(req.user.id, 'cancel_registration', '取消报名：' + reg.event_title + ' #' + id);

    res.json({ message: '已取消报名' });
});

module.exports = router;
