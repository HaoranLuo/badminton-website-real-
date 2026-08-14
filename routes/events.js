// 活动路由

const express = require('express');
const { getDb } = require('../db/init');
const { requireAuth, requireAdmin, auditLog } = require('../middleware/auth');

const router = express.Router();

// GET /api/events - 获取活动列表（含分组和报名数）
router.get('/', (req, res) => {
    const db = getDb();
    const events = db.prepare('SELECT * FROM events ORDER BY created_at DESC').all();

    const result = events.map(ev => {
        const groups = db.prepare(
            `SELECT eg.*,
             (SELECT COUNT(*) FROM registrations r WHERE r.group_id = eg.id AND r.status = 'confirmed') as registration_count
             FROM event_groups eg WHERE eg.event_id = ?`
        ).all(ev.id);
        return { ...ev, groups };
    });

    res.json({ events: result });
});

// POST /api/events - 创建活动 (admin)
router.post('/', requireAuth, requireAdmin, (req, res) => {
    const { title, description, location, eventDate, eventType, checkinQr, registerQr, miniprogramQr, miniprogramUrl, registrationOpensAt, registrationClosesAt, cancellationClosesAt } = req.body;

    if (!title) {
        return res.status(400).json({ error: '请填写活动名称' });
    }

    const db = getDb();
    const result = db.prepare(
        'INSERT INTO events (title, description, location, event_date, event_type, checkin_qr, register_qr, miniprogram_qr, miniprogram_url, registration_opens_at, registration_closes_at, cancellation_closes_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(title, description || '', location || '', eventDate || null, eventType || 'weekly', checkinQr || null, registerQr || null, miniprogramQr || null, miniprogramUrl || null, registrationOpensAt || null, registrationClosesAt || null, cancellationClosesAt || null, req.user.id);

    auditLog(req.user.id, 'create_event', '创建活动: ' + title);

    res.status(201).json({ id: result.lastInsertRowid, message: '活动创建成功' });
});

// PUT /api/events/:id - 编辑活动 (admin)
router.put('/:id', requireAuth, requireAdmin, (req, res) => {
    const { title, description, location, eventDate, eventType, checkinQr, registerQr, miniprogramQr, miniprogramUrl, registrationOpensAt, registrationClosesAt, cancellationClosesAt } = req.body;
    const { id } = req.params;

    const db = getDb();
    const event = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
    if (!event) {
        return res.status(404).json({ error: '活动不存在' });
    }

    db.prepare('UPDATE events SET title = ?, description = ?, location = ?, event_date = ?, event_type = ?, checkin_qr = ?, register_qr = ?, miniprogram_qr = ?, miniprogram_url = ?, registration_opens_at = ?, registration_closes_at = ?, cancellation_closes_at = ? WHERE id = ?')
        .run(
            title || event.title,
            description !== undefined ? description : event.description,
            location !== undefined ? location : event.location,
            eventDate !== undefined ? eventDate : event.event_date,
            eventType !== undefined ? eventType : (event.event_type || 'weekly'),
            checkinQr !== undefined ? checkinQr : event.checkin_qr,
            registerQr !== undefined ? registerQr : event.register_qr,
            miniprogramQr !== undefined ? miniprogramQr : event.miniprogram_qr,
            miniprogramUrl !== undefined ? miniprogramUrl : event.miniprogram_url,
            registrationOpensAt !== undefined ? registrationOpensAt : event.registration_opens_at,
            registrationClosesAt !== undefined ? registrationClosesAt : event.registration_closes_at,
            cancellationClosesAt !== undefined ? cancellationClosesAt : event.cancellation_closes_at,
            id
        );

    auditLog(req.user.id, 'update_event', '编辑活动: ' + (title || event.title));

    res.json({ message: '活动更新成功' });
});

// PUT /api/events/:id/end - 结束活动 (admin)
router.put('/:id/end', requireAuth, requireAdmin, (req, res) => {
    const { id } = req.params;

    const db = getDb();
    const event = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
    if (!event) {
        return res.status(404).json({ error: '活动不存在' });
    }

    db.prepare('UPDATE events SET status = ? WHERE id = ?').run('ended', id);
    auditLog(req.user.id, 'end_event', '结束活动: ' + event.title);

    res.json({ message: '活动已结束' });
});

// POST /api/events/:id/groups - 创建分组 (admin)
router.post('/:id/groups', requireAuth, requireAdmin, (req, res) => {
    const { id } = req.params;
    const { name, capacity } = req.body;

    if (!name) {
        return res.status(400).json({ error: '请填写分组名称' });
    }

    const db = getDb();
    const event = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
    if (!event) {
        return res.status(404).json({ error: '活动不存在' });
    }

    const result = db.prepare('INSERT INTO event_groups (event_id, name, capacity) VALUES (?, ?, ?)')
        .run(id, name, capacity || 20);

    auditLog(req.user.id, 'create_group', '为活动 "' + event.title + '" 创建分组: ' + name);

    res.status(201).json({ id: result.lastInsertRowid, message: '分组创建成功' });
});

// DELETE /api/events/:id - 删除活动 (admin)
router.delete('/:id', requireAuth, requireAdmin, (req, res) => {
    const { id } = req.params;
    const db = getDb();

    const event = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
    if (!event) {
        return res.status(404).json({ error: '活动不存在' });
    }

    // 删除关联数据
    db.prepare('DELETE FROM registrations WHERE group_id IN (SELECT id FROM event_groups WHERE event_id = ?)').run(id);
    db.prepare('DELETE FROM event_groups WHERE event_id = ?').run(id);
    db.prepare('DELETE FROM checkins WHERE event_id = ?').run(id);
    db.prepare('DELETE FROM lottery_winners WHERE event_id = ?').run(id);
    db.prepare('DELETE FROM events WHERE id = ?').run(id);

    auditLog(req.user.id, 'delete_event', '删除活动: ' + event.title);

    res.json({ message: '活动已删除' });
});

module.exports = router;
