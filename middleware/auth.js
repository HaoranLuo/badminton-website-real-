// JWT 认证中间件

const jwt = require('jsonwebtoken');
const { getDb } = require('../db/init');

const DEV_SECRET = 'dev-secret-change-in-production';
const JWT_SECRET = process.env.JWT_SECRET || DEV_SECRET;

if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
    throw new Error('生产环境必须配置至少 32 个字符的 JWT_SECRET');
}

function readToken(req) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) return authHeader.slice(7);
    const cookies = Object.fromEntries((req.headers.cookie || '').split(';').map(part => {
        const index = part.indexOf('=');
        return index < 0 ? ['', ''] : [part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1))];
    }).filter(([key]) => key));
    return cookies.club_session || null;
}

// 生成 JWT token
function generateToken(user) {
    return jwt.sign(
        { id: user.id, studentId: user.student_id, role: user.role, passwordChangedAt: user.password_changed_at || null },
        JWT_SECRET,
        { expiresIn: '7d' }
    );
}

// 验证 token，将用户信息挂载到 req.user
function requireAuth(req, res, next) {
    const token = readToken(req);
    if (!token) {
        return res.status(401).json({ error: '请先登录' });
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        const db = getDb();
        const user = db.prepare('SELECT id, name, student_id, email, phone, college, role, account_status, must_change_password, password_changed_at FROM users WHERE id = ?').get(decoded.id);
        if (!user || user.account_status !== 'active') {
            return res.status(401).json({ error: '用户不存在' });
        }
        if ((decoded.passwordChangedAt || null) !== (user.password_changed_at || null)) {
            return res.status(401).json({ error: '登录状态已失效，请重新登录' });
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
