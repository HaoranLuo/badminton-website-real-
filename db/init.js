// 数据库初始化 - 建表 + 种子数据 (使用 sql.js，纯 JS 无需编译)

const initSqlJs = require('sql.js');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'database.sqlite');

let db;       // sql.js Database 实例
let wrapper;  // 兼容 better-sqlite3 API 的包装器

// 将 sql.js 包装成类似 better-sqlite3 的同步 API
class DbWrapper {
    constructor(sqlDb) {
        this.sqlDb = sqlDb;
    }

    // 执行多条 SQL（用于 DDL），sql.js run() 只执行一条，必须用 exec()
    exec(sql) {
        this.sqlDb.exec(sql);
        saveDbFile();
    }

    prepare(sql) {
        const self = this;
        return {
            all: function (...params) {
                try {
                    const stmt = self.sqlDb.prepare(sql);
                    if (params.length) stmt.bind(params);
                    const results = [];
                    while (stmt.step()) {
                        results.push(stmt.getAsObject());
                    }
                    stmt.free();
                    return results;
                } catch (e) {
                    console.error('SQL error:', sql.substring(0, 100), e.message);
                    return [];
                }
            },
            get: function (...params) {
                try {
                    const stmt = self.sqlDb.prepare(sql);
                    if (params.length) stmt.bind(params);
                    const result = stmt.step() ? stmt.getAsObject() : undefined;
                    stmt.free();
                    return result;
                } catch (e) {
                    console.error('SQL error:', sql.substring(0, 100), e.message);
                    return undefined;
                }
            },
            run: function (...params) {
                try {
                    // sql.js db.run() 不支持参数绑定，必须用 prepare/bind/step
                    const stmt = self.sqlDb.prepare(sql);
                    if (params.length) stmt.bind(params);
                    stmt.step();
                    // 在 stmt.free() 之前获取 last_insert_rowid
                    let lastInsertRowid = 0;
                    try {
                        const idStmt = self.sqlDb.prepare('SELECT last_insert_rowid()');
                        if (idStmt.step()) {
                            const obj = idStmt.getAsObject();
                            lastInsertRowid = obj['last_insert_rowid()'] || 0;
                        }
                        idStmt.free();
                    } catch (e) { /* 非 INSERT 语句 */ }
                    stmt.free();
                    saveDbFile();
                    return { lastInsertRowid, changes: self.sqlDb.getRowsModified() };
                } catch (e) {
                    console.error('SQL error:', sql.substring(0, 100), e.message);
                    throw e;
                }
            }
        };
    }
}

function saveDbFile() {
    try {
        if (db) {
            const data = db.export();
            fs.writeFileSync(DB_PATH, Buffer.from(data));
        }
    } catch (e) {
        console.error('数据库文件保存失败:', e.message);
    }
}

// 同步获取数据库实例（必须在 initDb 完成后调用）
function getDb() {
    if (!wrapper) {
        throw new Error('数据库尚未初始化，请先调用 initDb()');
    }
    return wrapper;
}

async function initDb() {
    const SQL = await initSqlJs();

    if (fs.existsSync(DB_PATH)) {
        try {
            const buffer = fs.readFileSync(DB_PATH);
            db = new SQL.Database(buffer);
        } catch (e) {
            console.error('读取数据库文件失败，创建新数据库:', e.message);
            db = new SQL.Database();
        }
    } else {
        db = new SQL.Database();
    }

    db.run('PRAGMA foreign_keys = ON');
    wrapper = new DbWrapper(db);

    wrapper.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            student_id TEXT NOT NULL UNIQUE,
            email TEXT NOT NULL,
            phone TEXT,
            college TEXT,
            role TEXT NOT NULL DEFAULT 'member',
            password_hash TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            description TEXT,
            location TEXT,
            event_date DATETIME,
            status TEXT NOT NULL DEFAULT 'open',
            event_type TEXT DEFAULT 'weekly',
            checkin_qr TEXT,
            register_qr TEXT,
            miniprogram_qr TEXT,
            miniprogram_url TEXT,
            created_by INTEGER REFERENCES users(id),
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS checkins (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id),
            event_id INTEGER NOT NULL REFERENCES events(id),
            checked_in_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(user_id, event_id)
        );

        CREATE TABLE IF NOT EXISTS lottery_winners (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL REFERENCES events(id),
            user_id INTEGER NOT NULL REFERENCES users(id),
            drawn_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(event_id)
        );

        CREATE TABLE IF NOT EXISTS event_groups (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            capacity INTEGER DEFAULT 20,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS registrations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id),
            group_id INTEGER NOT NULL REFERENCES event_groups(id) ON DELETE CASCADE,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(user_id, group_id)
        );

        CREATE TABLE IF NOT EXISTS join_applications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            student_id TEXT NOT NULL,
            email TEXT NOT NULL,
            phone TEXT NOT NULL,
            message TEXT,
            status TEXT NOT NULL DEFAULT 'pending',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS finance_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
            amount REAL NOT NULL,
            description TEXT NOT NULL,
            is_public INTEGER DEFAULT 1,
            record_date TEXT NOT NULL,
            created_by INTEGER REFERENCES users(id),
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS inventory_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            category TEXT DEFAULT '其他',
            quantity INTEGER DEFAULT 0,
            unit TEXT DEFAULT '个',
            description TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS gallery_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            image_url TEXT,
            event_date TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER REFERENCES users(id),
            action TEXT NOT NULL,
            details TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    `);

    // 兼容旧数据库：添加新字段
    try { wrapper.exec('ALTER TABLE events ADD COLUMN checkin_qr TEXT'); } catch (e) { /* 字段已存在 */ }
    try { wrapper.exec('ALTER TABLE events ADD COLUMN miniprogram_qr TEXT'); } catch (e) { /* 字段已存在 */ }
    try { wrapper.exec('ALTER TABLE events ADD COLUMN miniprogram_url TEXT'); } catch (e) { /* 字段已存在 */ }
    try { wrapper.exec('ALTER TABLE events ADD COLUMN event_type TEXT DEFAULT \'weekly\''); } catch (e) { /* 字段已存在 */ }
    try { wrapper.exec('ALTER TABLE events ADD COLUMN register_qr TEXT'); } catch (e) { /* 字段已存在 */ }

    // 种子数据：仅在用户表为空时插入
    const userCount = wrapper.prepare('SELECT COUNT(*) as count FROM users').get();
    if (!userCount || userCount.count === 0) {
        seedData(wrapper);
    }

    console.log('数据库初始化完成');
    return wrapper;
}

function seedData(d) {
    const passwordHash = bcrypt.hashSync('admin123', 10);

    d.prepare(
        'INSERT INTO users (name, student_id, email, phone, college, role, password_hash) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run('社长', 'admin', 'admin@example.com', '13800000000', '计算机学院', 'president', passwordHash);

    const insertEvent = d.prepare(
        'INSERT INTO events (title, description, location, event_date, status, created_by) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const insertGroup = d.prepare(
        'INSERT INTO event_groups (event_id, name, capacity) VALUES (?, ?, ?)'
    );

    const now = new Date();
    const sat = new Date(now);
    sat.setDate(now.getDate() + (6 - now.getDay()));
    if (sat <= now) sat.setDate(sat.getDate() + 7);
    const satStr = sat.toISOString().slice(0, 10) + ' 14:00';

    const nextMonth = new Date(now);
    nextMonth.setMonth(now.getMonth() + 1);
    const nextMonthStr = nextMonth.toISOString().slice(0, 10) + ' 09:00';

    const ev1 = insertEvent.run('周末友谊赛', '每周六下午，体育馆羽毛球场，欢迎所有水平的同学参加！', '体育馆A区', satStr, 'open', 1);
    insertGroup.run(ev1.lastInsertRowid, '新手场', 20);
    insertGroup.run(ev1.lastInsertRowid, '高手场', 20);

    const ev2 = insertEvent.run('春季杯赛', '年度大型比赛，设单打、双打项目，丰厚奖品等你来拿！', '体育馆主馆', nextMonthStr, 'open', 1);
    insertGroup.run(ev2.lastInsertRowid, '男单', 16);
    insertGroup.run(ev2.lastInsertRowid, '女单', 16);
    insertGroup.run(ev2.lastInsertRowid, '混双', 12);

    const pastDate = new Date(now);
    pastDate.setDate(now.getDate() - 14);
    const pastStr = pastDate.toISOString().slice(0, 10) + ' 19:00';
    const ev3 = insertEvent.run('技术培训课', '专业教练指导，提升你的羽毛球技术水平。', '体育馆B区', pastStr, 'ended', 1);
    insertGroup.run(ev3.lastInsertRowid, '基础班', 20);

    const insertFinance = d.prepare(
        'INSERT INTO finance_records (type, amount, description, is_public, record_date, created_by) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertFinance.run('income', 6000, '会费收入（2026年春季）', 1, '2026-03-15', 1);
    insertFinance.run('expense', 2500, '购买羽毛球拍（10支）', 1, '2026-03-10', 1);
    insertFinance.run('income', 4200, '比赛报名费', 1, '2026-03-01', 1);
    insertFinance.run('expense', 3000, '场地租金（3月）', 1, '2026-02-28', 1);
    insertFinance.run('expense', 1200, '购买羽毛球（200个）', 1, '2026-02-20', 1);

    const insertInventory = d.prepare(
        'INSERT INTO inventory_items (name, category, quantity, unit, description) VALUES (?, ?, ?, ?, ?)'
    );
    insertInventory.run('羽毛球拍', '固定资产', 25, '支', 'YONEX品牌，适合比赛使用');
    insertInventory.run('羽毛球', '消耗品', 150, '个', '比赛级羽毛球');
    insertInventory.run('社团队服', '固定资产', 60, '件', '社团统一队服，各尺码');
    insertInventory.run('奖牌奖杯', '奖品类', 15, '个', '用于比赛颁奖');
    insertInventory.run('运动包', '固定资产', 20, '个', '社团专用运动包');

    console.log('种子数据已插入');
}

module.exports = { getDb, initDb };
