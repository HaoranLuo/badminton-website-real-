// 羽毛球社团网站 - Express 后端服务

require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const { initDb } = require('./db/init');

const app = express();
const PORT = process.env.PORT || 3000;

// 确保 uploads 目录存在
const uploadsDir = path.join(__dirname, 'public', 'uploads');
const tempDir = path.join(__dirname, 'uploads', 'temp');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}
if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
}

// 中间件
app.use(express.json());
app.disable('x-powered-by');
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' https://unpkg.com 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'");
    next();
});
app.use(express.static(path.join(__dirname, 'public')));

// 安全与防滥用：全局基础限流 (每个 IP 15分钟内最多 1000 次请求)
const rateLimit = require('express-rate-limit');
const globalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 1000,
    message: { error: '请求过于频繁，请稍后再试' }
});
app.use('/api/', globalLimiter);

// 路由
app.use('/api/auth', require('./routes/auth'));
app.use('/api/events', require('./routes/events'));
app.use('/api/registrations', require('./routes/registrations'));
app.use('/api/applications', require('./routes/applications'));
app.use('/api/finance', require('./routes/finance'));
app.use('/api/inventory', require('./routes/inventory'));
app.use('/api/members', require('./routes/members'));
app.use('/api/stats', require('./routes/stats'));
app.use('/api/checkin', require('./routes/checkin'));
app.get('/health', (req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

app.use('/api', (err, req, res, next) => {
    console.error('API error:', err.message);
    if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: '上传文件过大' });
    if (err.message && err.message.includes('只支持')) return res.status(400).json({ error: err.message });
    res.status(500).json({ error: '服务器暂时无法处理请求' });
});

// SPA fallback - 所有非 API 请求返回 index.html
app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
        return res.status(404).json({ error: '接口不存在' });
    }
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// 先初始化数据库，再启动服务
initDb().then(() => {
    app.listen(PORT, () => {
        console.log('🏸 羽毛球社团网站已启动: http://localhost:' + PORT);
        console.log('   管理员账号: admin / admin123');
    });
}).catch(err => {
    console.error('数据库初始化失败:', err);
    process.exit(1);
});
