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
app.use(express.static(path.join(__dirname, 'public')));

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
