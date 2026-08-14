// 签到、抽奖、排行榜路由

const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { getDb } = require('../db/init');
const { requireAuth, requireAdmin, auditLog } = require('../middleware/auth');

const router = express.Router();

// 配置文件上传
const storage = multer.diskStorage({
    destination: path.join(__dirname, '..', 'public', 'uploads'),
    filename: function (req, file, cb) {
        const ext = path.extname(file.originalname);
        cb(null, Date.now() + '-' + Math.round(Math.random() * 1E9) + ext);
    }
});
const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: function (req, file, cb) {
        if (!file.mimetype.startsWith('image/')) {
            return cb(new Error('只允许上传图片文件'));
        }
        cb(null, true);
    }
});

// POST /api/checkin/upload - 上传二维码图片（管理员）
router.post('/upload', requireAuth, requireAdmin, upload.single('file'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: '请选择图片文件' });
    }
    const url = '/uploads/' + req.file.filename;
    res.json({ url, message: '上传成功' });
});

// POST /api/checkin/:eventId - 用户签到（需登录）
router.post('/:eventId', requireAuth, (req, res) => {
    const eventId = parseInt(req.params.eventId);
    const db = getDb();

    const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
    if (!event) {
        return res.status(404).json({ error: '活动不存在' });
    }
    if (event.status === 'ended') {
        return res.status(400).json({ error: '活动已结束，无法签到' });
    }

    const registered = db.prepare(`
        SELECT r.id FROM registrations r
        JOIN event_groups eg ON eg.id = r.group_id
        WHERE r.user_id = ? AND eg.event_id = ? AND r.status = 'confirmed'
    `).get(req.user.id, eventId);
    if (!registered) return res.status(403).json({ error: '只有已报名成员可以签到' });

    if (event.event_date) {
        const eventTime = new Date(event.event_date).getTime();
        const now = Date.now();
        if (Number.isFinite(eventTime) && (now < eventTime - 2 * 60 * 60 * 1000 || now > eventTime + 6 * 60 * 60 * 1000)) {
            return res.status(400).json({ error: '当前不在签到时间内' });
        }
    }

    // 检查是否已签到
    const existing = db.prepare('SELECT * FROM checkins WHERE user_id = ? AND event_id = ?').get(req.user.id, eventId);
    if (existing) {
        return res.status(400).json({ error: '您已签到过该活动' });
    }

    try {
        db.prepare('INSERT INTO checkins (user_id, event_id) VALUES (?, ?)').run(req.user.id, eventId);
    } catch (e) {
        if (e.message && e.message.includes('UNIQUE')) {
            return res.status(400).json({ error: '您已签到过该活动' });
        }
        throw e;
    }

    auditLog(req.user.id, 'checkin', '签到活动: ' + event.title);

    res.json({ message: '签到成功！', checkedInAt: new Date().toISOString() });
});

// GET /api/checkin/:eventId/status - 查询当前用户签到状态
router.get('/:eventId/status', requireAuth, (req, res) => {
    const eventId = parseInt(req.params.eventId);
    const db = getDb();

    const checkin = db.prepare('SELECT * FROM checkins WHERE user_id = ? AND event_id = ?').get(req.user.id, eventId);

    // 查看抽奖结果
    let lotteryWinner = null;
    if (checkin) {
        const winner = db.prepare(
            `SELECT lw.drawn_at, u.name, u.student_id
             FROM lottery_winners lw
             JOIN users u ON u.id = lw.user_id
             WHERE lw.event_id = ?`
        ).get(eventId);
        if (winner) {
            lotteryWinner = winner;
        }
    }

    res.json({
        checkedIn: !!checkin,
        checkin: checkin || null,
        lotteryWinner
    });
});

// GET /api/checkin/event/:id - 管理员查看某活动签到名单
router.get('/event/:id', requireAuth, requireAdmin, (req, res) => {
    const eventId = parseInt(req.params.id);
    const db = getDb();

    const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
    if (!event) {
        return res.status(404).json({ error: '活动不存在' });
    }

    const checkins = db.prepare(
        `SELECT c.id, c.checked_in_at, u.name, u.student_id, u.college, u.email
         FROM checkins c
         JOIN users u ON u.id = c.user_id
         WHERE c.event_id = ?
         ORDER BY c.checked_in_at DESC`
    ).all(eventId);

    const winner = db.prepare(
        `SELECT lw.drawn_at, u.name, u.student_id
         FROM lottery_winners lw
         JOIN users u ON u.id = lw.user_id
         WHERE lw.event_id = ?`
    ).get(eventId);

    res.json({
        event: { id: event.id, title: event.title, status: event.status },
        checkins,
        checkinCount: checkins.length,
        lotteryWinner: winner || null
    });
});

// POST /api/checkin/event/:id/lottery - 管理员抽取红包（仅活动结束且有签到者）
router.post('/event/:id/lottery', requireAuth, requireAdmin, (req, res) => {
    const eventId = parseInt(req.params.id);
    const db = getDb();

    const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
    if (!event) {
        return res.status(404).json({ error: '活动不存在' });
    }
    if (event.status !== 'ended') {
        return res.status(400).json({ error: '活动尚未结束，不能抽奖' });
    }

    // 检查是否已抽过奖
    const existing = db.prepare('SELECT * FROM lottery_winners WHERE event_id = ?').get(eventId);
    if (existing) {
        const winner = db.prepare('SELECT name, student_id FROM users WHERE id = ?').get(existing.user_id);
        return res.status(400).json({ error: '该活动已经抽过奖了', winner: { ...existing, ...winner } });
    }

    // 获取签到名单
    const checkins = db.prepare('SELECT user_id FROM checkins WHERE event_id = ?').all(eventId);
    if (checkins.length === 0) {
        return res.status(400).json({ error: '该活动无人签到，无法抽奖' });
    }

    // 随机抽取
    const randomIndex = Math.floor(Math.random() * checkins.length);
    const winnerUserId = checkins[randomIndex].user_id;

    db.prepare('INSERT INTO lottery_winners (event_id, user_id) VALUES (?, ?)').run(eventId, winnerUserId);

    const winner = db.prepare('SELECT name, student_id FROM users WHERE id = ?').get(winnerUserId);

    auditLog(req.user.id, 'lottery_draw', '活动 "' + event.title + '" 抽奖，中奖: ' + winner.name);

    res.json({
        message: '抽奖完成！',
        winner: {
            name: winner.name,
            studentId: winner.student_id,
            drawnAt: new Date().toISOString()
        }
    });
});

// GET /api/checkin/event/:id/lottery-result - 查看抽奖结果
router.get('/event/:id/lottery-result', (req, res) => {
    const eventId = parseInt(req.params.id);
    const db = getDb();

    const winner = db.prepare(
        `SELECT lw.drawn_at, u.name, u.student_id
         FROM lottery_winners lw
         JOIN users u ON u.id = lw.user_id
         WHERE lw.event_id = ?`
    ).get(eventId);

    if (!winner) {
        return res.json({ drawn: false });
    }

    res.json({ drawn: true, winner });
});

// GET /api/checkin/mine - 查询当前用户所有签到（返回已签到活动 ID 列表）
router.get('/mine', requireAuth, (req, res) => {
    const db = getDb();
    const checkins = db.prepare('SELECT event_id FROM checkins WHERE user_id = ?').all(req.user.id);
    res.json({ eventIds: checkins.map(c => c.event_id) });
});

// GET /api/checkin/leaderboard - 签到排行榜
router.get('/leaderboard', (req, res) => {
    const db = getDb();

    const leaderboard = db.prepare(
        `SELECT substr(u.name, 1, 1) || '**' as name, u.college, COUNT(c.id) as checkin_count
         FROM checkins c
         JOIN users u ON u.id = c.user_id
         GROUP BY c.user_id
         ORDER BY checkin_count DESC
         LIMIT 50`
    ).all();

    res.json({ leaderboard });
});

module.exports = router;
