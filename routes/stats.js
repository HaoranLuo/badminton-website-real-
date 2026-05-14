// 统计概览路由 (admin)

const express = require('express');
const { getDb } = require('../db/init');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// GET /api/stats - 后台数据概览
router.get('/', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();

    const memberCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
    const eventCount = db.prepare('SELECT COUNT(*) as count FROM events').get().count;
    const registrationCount = db.prepare('SELECT COUNT(*) as count FROM registrations').get().count;

    const incomeTotal = db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM finance_records WHERE type = 'income'").get().total;
    const expenseTotal = db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM finance_records WHERE type = 'expense'").get().total;
    const balance = incomeTotal - expenseTotal;

    const recentEvents = db.prepare('SELECT * FROM events ORDER BY created_at DESC LIMIT 5').all();
    const result = recentEvents.map(ev => {
        const groups = db.prepare(
            `SELECT eg.*,
             (SELECT COUNT(*) FROM registrations r WHERE r.group_id = eg.id) as registration_count
             FROM event_groups eg WHERE eg.event_id = ?`
        ).all(ev.id);
        return { ...ev, groups };
    });

    res.json({
        memberCount,
        eventCount,
        registrationCount,
        balance,
        recentEvents: result
    });
});

module.exports = router;
