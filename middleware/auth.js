// JWT 认证中间件

const jwt = require('jsonwebtoken');
const { getDb } = require('../db/init');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';

// 生成 JWT token
function generateToken(user) {
    return jwt.sign(
        { id: user.id, studentId: user.student_id, role: user.role },
        JWT_SECRET,
        { expiresIn: '7d' }
    );
}

// 验证 token，将用户信息挂载到 req.user
function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: '请先登录' });
    }

    const token = authHeader.split(' ')[1];
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        const db = getDb();
        const user = db.prepare('SELECT id, name, student_id, email, phone, college, role FROM users WHERE id = ?').get(decoded.id);
        if (!user) {
            return res.status(401).json({ error: '用户不存在' });
        }
        req.user = user;
        next();
    } catch (err) {
        return res.status(401).json({ error: '登录已过期，请重新登录' });
    }
}

// 要求管理员权限（在 requireAuth 之后使用）
function requireAdmin(req, res, next) {
    if (!req.user || (req.user.role !== 'admin' && req.user.role !== 'president')) {
        return res.status(403).json({ error: '权限不足，需要管理员权限' });
    }
    next();
}

// 记录审计日志
function auditLog(userId, action, details) {
    try {
        const db = getDb();
        db.prepare('INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)').run(userId, action, details || '');
    } catch (e) {
        console.error('审计日志写入失败:', e.message);
    }
}

module.exports = { generateToken, requireAuth, requireAdmin, auditLog, JWT_SECRET };
