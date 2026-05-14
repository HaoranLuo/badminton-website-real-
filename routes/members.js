// 会员路由

const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const XLSX = require('xlsx');
const { getDb } = require('../db/init');
const { requireAuth, requireAdmin, auditLog } = require('../middleware/auth');

const router = express.Router();

// 配置文件上传（临时目录）
const upload = multer({
    dest: path.join(__dirname, '..', 'uploads', 'temp'),
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: function (req, file, cb) {
        const ext = path.extname(file.originalname).toLowerCase();
        if (ext !== '.xlsx' && ext !== '.xls' && ext !== '.csv') {
            return cb(new Error('只支持 .xlsx / .xls / .csv 格式'));
        }
        cb(null, true);
    }
});

// GET /api/members - 会员列表 (admin)
router.get('/', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();
    const members = db.prepare(
        'SELECT id, name, student_id, email, phone, college, role, created_at FROM users ORDER BY created_at DESC'
    ).all();
    res.json({ members });
});

// POST /api/members/bulk-upload - 批量上传社员 (admin)
router.post('/bulk-upload', requireAuth, requireAdmin, upload.single('file'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: '请上传 Excel 文件' });
    }

    const filePath = req.file.path;
    let workbook;
    try {
        workbook = XLSX.readFile(filePath);
    } catch (e) {
        // 清理临时文件
        try { fs.unlinkSync(filePath); } catch (_) { }
        return res.status(400).json({ error: '文件解析失败，请检查文件格式' });
    }

    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

    if (rows.length === 0) {
        try { fs.unlinkSync(filePath); } catch (_) { }
        return res.status(400).json({ error: 'Excel 文件中没有数据' });
    }

    // 列名映射（支持中英文表头）
    const results = { created: [], skipped: [], errors: [] };
    const defaultPassword = bcrypt.hashSync('badminton123', 10);
    const db = getDb();

    const insertStmt = db.prepare(
        'INSERT INTO users (name, student_id, email, phone, college, role, password_hash) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );

    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const rowNum = i + 2; // Excel 行号（第1行是表头）

        // 兼容中英文列名
        const name = (row['姓名'] || row['name'] || row['Name'] || '').toString().trim();
        const studentId = (row['学号'] || row['student_id'] || row['studentId'] || row['StudentID'] || '').toString().trim();
        const email = (row['邮箱'] || row['email'] || row['Email'] || row['E-mail'] || '').toString().trim();
        const phone = (row['电话'] || row['phone'] || row['Phone'] || row['手机'] || '').toString().trim();
        const college = (row['学院'] || row['college'] || row['College'] || row['院系'] || '').toString().trim();

        // 必填校验
        if (!name || !studentId || !email || !phone) {
            results.errors.push({ row: rowNum, name: name || '(空)', reason: '必填字段缺失（姓名/学号/邮箱/电话）' });
            continue;
        }

        // 学号去重
        const existing = db.prepare('SELECT id FROM users WHERE student_id = ?').get(studentId);
        if (existing) {
            results.skipped.push({ row: rowNum, name, studentId, reason: '学号已存在' });
            continue;
        }

        // 邮箱去重
        const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
        if (existingEmail) {
            results.skipped.push({ row: rowNum, name, studentId, reason: '邮箱已存在' });
            continue;
        }

        try {
            insertStmt.run(name, studentId, email, phone, college || '', 'member', defaultPassword);
            results.created.push({ row: rowNum, name, studentId });
        } catch (e) {
            results.errors.push({ row: rowNum, name, studentId, reason: e.message });
        }
    }

    // 清理临时文件
    try { fs.unlinkSync(filePath); } catch (_) { }

    auditLog(req.user.id, 'bulk_upload_members', `批量导入 ${results.created.length} 名社员`);

    res.json({
        message: `导入完成：新增 ${results.created.length} 人，跳过 ${results.skipped.length} 人，失败 ${results.errors.length} 人`,
        total: rows.length,
        created: results.created,
        skipped: results.skipped,
        errors: results.errors
    });
});

// PUT /api/members/:id - 编辑成员信息 (admin)
router.put('/:id', requireAuth, requireAdmin, (req, res) => {
    const memberId = parseInt(req.params.id);
    const { name, email, phone, college, role } = req.body;
    const db = getDb();

    const member = db.prepare('SELECT * FROM users WHERE id = ?').get(memberId);
    if (!member) {
        return res.status(404).json({ error: '成员不存在' });
    }

    // 不允许修改自己的角色
    if (memberId === req.user.id && role && role !== member.role) {
        return res.status(400).json({ error: '不能修改自己的角色' });
    }

    db.prepare('UPDATE users SET name = ?, email = ?, phone = ?, college = ?, role = ? WHERE id = ?')
        .run(
            name || member.name,
            email !== undefined ? email : member.email,
            phone !== undefined ? phone : member.phone,
            college !== undefined ? college : (member.college || ''),
            role || member.role,
            memberId
        );

    auditLog(req.user.id, 'update_member', `编辑成员: ${name || member.name}`);

    res.json({ message: '成员信息已更新' });
});

// DELETE /api/members/:id - 删除成员 (admin)
router.delete('/:id', requireAuth, requireAdmin, (req, res) => {
    const memberId = parseInt(req.params.id);
    const db = getDb();

    const member = db.prepare('SELECT * FROM users WHERE id = ?').get(memberId);
    if (!member) {
        return res.status(404).json({ error: '成员不存在' });
    }

    if (memberId === req.user.id) {
        return res.status(400).json({ error: '不能删除自己' });
    }

    // 解除该成员创建的活动和财务记录的外键引用
    db.prepare('UPDATE events SET created_by = NULL WHERE created_by = ?').run(memberId);
    db.prepare('UPDATE finance_records SET created_by = NULL WHERE created_by = ?').run(memberId);
    // 删除关联数据
    db.prepare('DELETE FROM registrations WHERE user_id = ?').run(memberId);
    db.prepare('DELETE FROM checkins WHERE user_id = ?').run(memberId);
    db.prepare('DELETE FROM lottery_winners WHERE user_id = ?').run(memberId);
    db.prepare('DELETE FROM audit_logs WHERE user_id = ?').run(memberId);
    db.prepare('DELETE FROM users WHERE id = ?').run(memberId);

    auditLog(req.user.id, 'delete_member', `删除成员: ${member.name} (${member.student_id})`);

    res.json({ message: '成员已删除' });
});

module.exports = router;
