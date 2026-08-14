// ==================== 前台主逻辑 ====================

// ==================== 导航与滚动 ====================

let myCheckedInEvents = new Set();

document.addEventListener('DOMContentLoaded', function() {
    initNavigation();
    updateUserUI();
    loadMyCheckins();
    loadActivities();
    loadMyRegistrationsPanel();
    loadFinanceAndInventory();
    loadCheckinLeaderboard();

    // 加入申请表单
    document.getElementById('joinForm').addEventListener('submit', handleJoinSubmit);

    // 登录表单
    document.getElementById('authForm').addEventListener('submit', handleAuthSubmit);

    // 汉堡菜单
    document.getElementById('hamburger').addEventListener('click', function() {
        document.getElementById('navMenu').classList.toggle('active');
    });

    // 初始化滚动动画
    initScrollAnimations();
    restoreSession().then(() => {
        updateUserUI();
        loadMyCheckins();
        loadActivities();
        loadMyRegistrationsPanel();
    });
});

function initScrollAnimations() {
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
            }
        });
    }, { threshold: 0.1 });

    document.querySelectorAll('.fade-up').forEach(el => {
        observer.observe(el);
    });
}

async function loadMyCheckins() {
    if (!isLoggedIn()) {
        myCheckedInEvents = new Set();
        return;
    }
    try {
        const data = await getMyCheckins();
        myCheckedInEvents = new Set(data.eventIds || []);
    } catch (e) {
        myCheckedInEvents = new Set();
    }
}

function initNavigation() {
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function(e) {
            e.preventDefault();
            const target = document.querySelector(this.getAttribute('href'));
            if (target) {
                target.scrollIntoView({ behavior: 'smooth' });
                document.getElementById('navMenu').classList.remove('active');
            }
        });
    });
}

// ==================== 用户状态 ====================

function updateUserUI() {
    const statusEl = document.getElementById('userStatus');
    if (!statusEl) return;

    if (isLoggedIn()) {
        const memberHub = document.getElementById('myActivities');
        if (memberHub) memberHub.hidden = false;
        const user = getUser();
        let html = '<div class="user-info" style="display:flex; align-items:center; gap:12px;">';
        html += '<span style="font-weight:600; color:var(--text-primary);">' + escapeHtml(user.name) + '</span>';
        if (isAdmin()) {
            html += '<a href="admin.html" class="btn-modern btn-outline" style="padding:6px 12px; font-size:0.8rem;"><i data-lucide="layout-dashboard"></i> 管理后台</a>';
        }
        html += '<button class="btn-modern btn-ghost" style="padding:6px 12px; font-size:0.8rem; color:#ff3b30;" onclick="handleLogout()"><i data-lucide="log-out"></i> 退出</button>';
        html += '</div>';
        statusEl.innerHTML = html;
        if (window.lucide) {
            lucide.createIcons({ root: statusEl });
        }
    } else {
        const memberHub = document.getElementById('myActivities');
        if (memberHub) memberHub.hidden = true;
        statusEl.innerHTML = '<button class="btn-login-pill" onclick="showLoginModal()"><i data-lucide="user" style="width:16px;height:16px;"></i> 登录账号</button>';
        if (window.lucide) {
            lucide.createIcons({ root: statusEl });
        }
    }
}

async function handleLogout() {
    await logout();
    myCheckedInEvents = new Set();
    updateUserUI();
    loadActivities();
    loadMyRegistrationsPanel();
    showToast('已退出登录', 'success');
}

// ==================== 登录/注册 Modal ====================

let authMode = 'login';

function showLoginModal() {
    authMode = 'login';
    document.getElementById('authModalTitle').textContent = '登录';
    document.getElementById('authSubmitBtn').textContent = '登录';
    document.getElementById('authSwitchText').textContent = '还没有账号？';
    document.getElementById('authSwitchLink').textContent = '立即注册';
    document.getElementById('registerFieldsName').style.display = 'none';
    document.getElementById('registerFieldsEmail').style.display = 'none';
    document.getElementById('registerFieldsPhone').style.display = 'none';
    document.getElementById('authFormMsg').innerHTML = '';
    document.getElementById('authForm').reset();
    document.getElementById('authModal').classList.add('show');
}

function closeAuthModal() {
    document.getElementById('authModal').classList.remove('show');
}

function toggleAuthMode() {
    if (authMode === 'login') {
        authMode = 'register';
        document.getElementById('authModalTitle').textContent = '注册';
        document.getElementById('authSubmitBtn').textContent = '注册';
        document.getElementById('authSwitchText').textContent = '已有账号？';
        document.getElementById('authSwitchLink').textContent = '立即登录';
        document.getElementById('registerFieldsEmail').style.display = 'block';
        document.getElementById('registerFieldsPhone').style.display = 'block';
        document.getElementById('registerFieldsName').style.display = 'block';
    } else {
        authMode = 'login';
        document.getElementById('authModalTitle').textContent = '登录';
        document.getElementById('authSubmitBtn').textContent = '登录';
        document.getElementById('authSwitchText').textContent = '还没有账号？';
        document.getElementById('authSwitchLink').textContent = '立即注册';
        document.getElementById('registerFieldsEmail').style.display = 'none';
        document.getElementById('registerFieldsPhone').style.display = 'none';
        document.getElementById('registerFieldsName').style.display = 'none';
    }
    document.getElementById('authFormMsg').innerHTML = '';
}

async function handleAuthSubmit(e) {
    e.preventDefault();
    const msgEl = document.getElementById('authFormMsg');
    msgEl.innerHTML = '';

    const account = document.getElementById('authAccount').value.trim();
    const password = document.getElementById('authPassword').value;

    if (!account || !password) {
        msgEl.innerHTML = '<div class="error-message">请输入学号或邮箱及密码</div>';
        return;
    }

    try {
        if (authMode === 'login') {
            await loginApi(account, password);
        } else {
            const name = document.getElementById('authName').value.trim();
            const studentId = account;
            const email = document.getElementById('authEmail').value.trim();
            const phone = document.getElementById('authPhone').value.trim();
            if (!email || !phone) {
                msgEl.innerHTML = '<div class="error-message">请填写所有必填项</div>';
                return;
            }
            await registerApi({ name, studentId, email, phone, password });
        }
        closeAuthModal();
        updateUserUI();
        loadActivities();
        loadMyRegistrationsPanel();
        const user = getUser();
        if (user && user.mustChangePassword) showChangePasswordModal();
    } catch (err) {
        msgEl.innerHTML = '<div class="error-message">' + escapeHtml(err.message) + '</div>';
    }
}

function showChangePasswordModal() {
    const currentPassword = window.prompt('这是首次使用的临时密码。请输入当前密码以设置新密码：');
    if (!currentPassword) return;
    const newPassword = window.prompt('请输入新密码（至少 8 位，同时包含字母和数字）：');
    if (!newPassword) return;
    changePassword(currentPassword, newPassword).then(() => {
        const user = getUser();
        if (user) { user.mustChangePassword = false; setUser(user); }
        showToast('密码已更新', 'success');
    }).catch(err => showToast('密码修改失败：' + err.message, 'error'));
}

// ==================== 活动列表 ====================

async function loadActivities() {
    const grid = document.getElementById('activitiesGrid');
    if (!grid) return;

    try {
        const data = await getEvents();
        if (!data.events || data.events.length === 0) {
            grid.innerHTML = '<div class="gallery-empty">暂无活动，敬请期待！</div>';
            return;
        }
        renderActivities(data.events);
    } catch (err) {
        grid.innerHTML = '<div class="error-message">加载活动失败：' + escapeHtml(err.message) + '</div>';
    }
}

function renderActivities(events) {
    const grid = document.getElementById('activitiesGrid');
    if (!grid) return;

    const isCompetition = ev => (ev.event_type || 'weekly') === 'competition';

    let html = '';
    events.forEach(ev => {
        const statusClass = ev.status === 'open' ? 'open' : ev.status === 'ongoing' ? 'ongoing' : 'ended';
        const statusText = ev.status === 'open' ? '报名中' : ev.status === 'ongoing' ? '进行中' : '已结束';
        const isEnded = ev.status === 'ended';
        const evType = ev.event_type || 'weekly';

        const d = new Date(ev.event_date);
        const dateStr = d.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' });
        const timeStr = d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });

        const typeLabel = evType === 'competition' ? '<i data-lucide="trophy" style="width:14px;height:14px;"></i> 比赛' : '<i data-lucide="feather" style="width:14px;height:14px;"></i> 周常';
        const typeBadgeClass = evType === 'competition' ? 'competition' : 'weekly';

        html += '<div class="activity-card">';
        html += '<div class="activity-header">';
        html += '<h3>' + escapeHtml(ev.title) + '</h3>';
        html += '<div style="display:flex;gap:6px;align-items:center;">';
        html += '<span class="event-type-badge ' + typeBadgeClass + '">' + typeLabel + '</span>';
        html += '<span class="activity-status ' + statusClass + '">' + statusText + '</span>';
        html += '</div></div>';

        if (ev.event_date) {
            html += '<div class="activity-date">';
            html += '<i data-lucide="calendar"></i>';
            html += '<span>' + dateStr + ' ' + timeStr + '</span>';
            html += '</div>';
        }

        html += '<p class="activity-description" style="color:var(--text-secondary); margin-bottom:16px;">' + escapeHtml(ev.description || '') + '</p>';
        if (ev.location) {
            html += '<p class="activity-location"><i data-lucide="map-pin" style="width:16px;height:16px;"></i> ' + escapeHtml(ev.location) + '</p>';
        }

        if (ev.groups && ev.groups.length > 0) {
            html += '<div class="activity-groups">';
            ev.groups.forEach(g => {
                const pct = g.capacity > 0 ? Math.round((g.registration_count / g.capacity) * 100) : 0;
                const isFull = g.registration_count >= g.capacity && g.capacity > 0;

                html += '<div class="group-item">';
                html += '<div class="group-header">';
                html += '<span class="group-name">' + escapeHtml(g.name) + '</span>';
                html += '<span class="group-capacity">' + g.registration_count + '/' + g.capacity + '人' + (isFull ? ' (已满)' : '') + '</span>';
                html += '</div>';
                html += '<div class="group-progress">';
                html += '<div class="progress-bar" style="width:' + pct + '%;' + (isFull ? 'background:#ccc;' : '') + '"></div>';
                html += '</div>';

                if (isEnded) {
                    html += '<button class="btn-register" disabled>活动已结束</button>';
                } else if (isFull) {
                    html += '<button class="btn-register" disabled>已满</button>';
                } else {
                    html += '<button class="btn-register" onclick="handleRegister(' + g.id + ', ' + g.capacity + ', ' + g.registration_count + ')">立即报名</button>';
                }
                html += '</div>';
            });
            html += '</div>';
        } else if (!isEnded) {
            html += '<p style="color:#999;font-size:0.85rem;text-align:center;">暂无分组，请等待管理员添加</p>';
        }

        // 底栏按钮：根据活动类型和签到状态显示不同按钮
        let bottomBtn = '';
        if (evType === 'competition' && ev.register_qr && !isEnded) {
            bottomBtn = '<button class="btn-register secondary" onclick="showCompetitionModal(\'' + escapeJs(ev.title) + '\', \'' + escapeJs(ev.register_qr || '') + '\')" style="margin-top:12px;"><i data-lucide="edit-3" style="width:16px;height:16px;margin-right:6px;vertical-align:middle;"></i> 报名参赛</button>';
        } else if (evType === 'weekly' && ev.checkin_qr && !isEnded) {
            if (myCheckedInEvents.has(ev.id)) {
                bottomBtn = '<button class="btn-register secondary" onclick="showCheckinModal(' + ev.id + ', \'' + escapeJs(ev.title) + '\', \'' + escapeJs(ev.checkin_qr || '') + '\', \'' + escapeJs(ev.miniprogram_qr || '') + '\', \'' + escapeJs(ev.miniprogram_url || '') + '\', \'' + statusText + '\')" style="margin-top:12px;"><i data-lucide="ticket" style="width:16px;height:16px;margin-right:6px;vertical-align:middle;"></i> 查看我的场地票</button>';
            } else {
                bottomBtn = '<button class="btn-register secondary" onclick="showCheckinModal(' + ev.id + ', \'' + escapeJs(ev.title) + '\', \'' + escapeJs(ev.checkin_qr || '') + '\', \'' + escapeJs(ev.miniprogram_qr || '') + '\', \'' + escapeJs(ev.miniprogram_url || '') + '\', \'' + statusText + '\')" style="margin-top:12px;"><i data-lucide="check-square" style="width:16px;height:16px;margin-right:6px;vertical-align:middle;"></i> 签到领票</button>';
            }
        }
        if (bottomBtn) {
            html += '<div class="checkin-entry">' + bottomBtn + '</div>';
        }

        html += '</div>';
    });

    grid.innerHTML = html;
    if(window.lucide) { lucide.createIcons(); }
}

// ==================== 签到领票 ====================

let currentCheckinEventId = null;

async function showCheckinModal(eventId, title, checkinQr, miniprogramQr, miniprogramUrl, statusText) {
    if (!isLoggedIn()) {
        showToast('请先登录后再签到！', 'error');
        showLoginModal();
        return;
    }

    currentCheckinEventId = eventId;
    const body = document.getElementById('checkinModalBody');

    // 先查询签到状态
    let checkedIn = false;
    let lotteryWinner = null;
    try {
        const status = await getCheckinStatus(eventId);
        checkedIn = status.checkedIn;
        lotteryWinner = status.lotteryWinner;
    } catch (e) { /* 忽略 */ }

    const incentiveHTML =
        '<div class="checkin-incentive">' +
        '<h4>💡 为什么签到很重要？</h4>' +
        '<p>签到率直接影响社团在学校评级的等级，更高的等级意味着更多的活动经费和更好的场地资源。</p>' +
        '<div class="checkin-benefits">' +
        '<span>🎁 每次活动抽取 <strong>5元红包</strong> x1</span>' +
        '<span>🏆 学期签到冠军获 <strong>羽毛球大礼包</strong></span>' +
        '<span>🎫 签到后方可领取体育小程序运动票</span>' +
        '</div>' +
        '</div>';

    if (checkedIn) {
        // 已签到：展示领票区
        let ticketHTML = '<div class="ticket-content">';
        ticketHTML += '<div class="checkin-success">✅ 签到成功！</div>';
        ticketHTML += '<h4>🎫 领取运动票</h4>';
        ticketHTML += '<p style="color:#666;margin-bottom:15px;">请使用微信扫描以下小程序码领票</p>';
        if (miniprogramQr) {
            ticketHTML += '<div class="ticket-qr-wrap"><img src="' + escapeHtml(miniprogramQr) + '" alt="小程序码" class="ticket-qr-img"></div>';
        }
        if (miniprogramUrl) {
            ticketHTML += '<div class="ticket-link"><p>或点击链接：</p><a href="' + escapeHtml(miniprogramUrl) + '" target="_blank" class="ticket-link-btn">打开体育小程序</a></div>';
        }
        if (lotteryWinner) {
            ticketHTML += '<div class="lottery-winner-badge">🎉 本期红包中奖者：<strong>' + escapeHtml(lotteryWinner.name) + '</strong>（' + escapeHtml(lotteryWinner.student_id) + '）</div>';
        }
        ticketHTML += '</div>';
        body.innerHTML = incentiveHTML + ticketHTML;
    } else {
        // 未签到：展示签到码
        let checkinHTML = '<div class="checkin-content">';
        checkinHTML += '<div class="checkin-steps">';
        checkinHTML += '<div class="checkin-step"><span class="step-num">1</span> 使用微信扫描下方二维码，前往西浦 Engagement 签到</div>';
        checkinHTML += '<div class="checkin-step"><span class="step-num">2</span> 完成签到后，返回此页面点击下方确认按钮</div>';
        checkinHTML += '<div class="checkin-step"><span class="step-num">3</span> 签到后即可解锁领票链接</div>';
        checkinHTML += '</div>';
        if (checkinQr) {
            checkinHTML += '<div class="checkin-qr-wrap"><img src="' + escapeHtml(checkinQr) + '" alt="签到二维码" class="checkin-qr-img"><p class="qr-hint">👆 微信扫码签到</p></div>';
        }
        checkinHTML += '<button class="btn-confirm-checkin" onclick="handleCheckin(' + eventId + ')">✅ 我已完成签到，确认签到</button>';
        checkinHTML += '</div>';
        body.innerHTML = incentiveHTML + checkinHTML;
    }

    document.getElementById('checkinModal').classList.add('show');
}

function closeCheckinModal() {
    document.getElementById('checkinModal').classList.remove('show');
    currentCheckinEventId = null;
}

async function handleCheckin(eventId) {
    try {
        await checkIn(eventId);
        myCheckedInEvents.add(eventId);
        showToast('签到成功！现在可以领票了 🎉', 'success');
        closeCheckinModal();
        loadActivities();
    } catch (err) {
        showToast('签到失败：' + err.message, 'error');
    }
}

// ==================== 比赛报名 Modal ====================

function showCompetitionModal(title, registerQr) {
    const body = document.getElementById('competitionModalBody');
    body.innerHTML =
        '<div class="checkin-content">' +
        '<h4>🏆 ' + escapeHtml(title) + '</h4>' +
        '<p style="color:#666;margin:10px 0;">请使用微信扫描以下二维码报名参赛</p>' +
        (registerQr ? '<div class="checkin-qr-wrap"><img src="' + escapeHtml(registerQr) + '" alt="报名二维码" class="checkin-qr-img"><p class="qr-hint">👆 微信扫码报名</p></div>' : '<p style="color:#999;">暂无报名二维码</p>') +
        '</div>';
    document.getElementById('competitionModal').classList.add('show');
}

function closeCompetitionModal() {
    document.getElementById('competitionModal').classList.remove('show');
}

// ==================== 签到排行榜 ====================

async function loadCheckinLeaderboard() {
    const dashboardEl = document.getElementById('dashboard');
    if (!dashboardEl) return;

    // 在社务公示下方插入排行榜
    let lbSection = document.getElementById('checkinLeaderboardSection');
    if (!lbSection) {
        lbSection = document.createElement('div');
        lbSection.id = 'checkinLeaderboardSection';
        lbSection.className = 'section';
        lbSection.innerHTML =
            '<div class="container">' +
            '<div class="section-header"><h2 class="section-title">签到排行榜</h2></div>' +
            '<div class="leaderboard-table-wrap">' +
            '<table class="leaderboard-table">' +
            '<thead><tr><th>排名</th><th>姓名</th><th>学院</th><th>签到次数</th></tr></thead>' +
            '<tbody id="leaderboardBody"><tr><td colspan="4" style="text-align:center;color:#999;">加载中...</td></tr></tbody>' +
            '</table>' +
            '</div>' +
            '</div>';
        dashboardEl.parentNode.insertBefore(lbSection, dashboardEl.nextSibling);
    }

    try {
        const data = await getCheckinLeaderboard();
        const list = data.leaderboard || [];
        const tbody = document.getElementById('leaderboardBody');
        if (!tbody) return;

        if (list.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#999;">暂无签到记录，快来签到吧！</td></tr>';
            return;
        }

        const medals = ['🥇', '🥈', '🥉'];
        tbody.innerHTML = list.map((item, i) =>
            '<tr>' +
            '<td>' + (medals[i] || (i + 1)) + '</td>' +
            '<td>' + escapeHtml(item.name) + '</td>' +
            '<td>' + escapeHtml(item.college || '-') + '</td>' +
            '<td><strong>' + item.checkin_count + '</strong> 次</td>' +
            '</tr>'
        ).join('');
    } catch (err) {
        const tbody = document.getElementById('leaderboardBody');
        if (tbody) tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#999;">加载失败</td></tr>';
    }
}

// ==================== 报名 ====================

async function handleRegister(groupId, capacity, count) {
    if (!isLoggedIn()) {
        showToast('请先登录后再报名！', 'error');
        showLoginModal();
        return;
    }

    try {
        await registerForEvent(groupId);
        showToast('报名成功！', 'success');
        loadActivities();
        loadMyRegistrationsPanel();
    } catch (err) {
        showToast('报名失败：' + err.message, 'error');
    }
}

async function loadMyRegistrationsPanel() {
    const section = document.getElementById('myActivities');
    const list = document.getElementById('myRegistrationsList');
    if (!section || !list) return;
    if (!isLoggedIn()) {
        section.hidden = true;
        list.innerHTML = '';
        return;
    }
    section.hidden = false;
    try {
        const data = await getMyRegistrations();
        const registrations = data.registrations || [];
        if (!registrations.length) {
            list.innerHTML = '<div class="member-empty"><strong>还没有报名</strong><span>从近期活动中选择一场，开始你的第一次训练。</span></div>';
            return;
        }
        list.innerHTML = registrations.map(reg =>
            '<article class="my-registration-card">' +
            '<div><span class="registration-state">已报名</span><h3>' + escapeHtml(reg.event_title) + '</h3>' +
            '<p>' + escapeHtml(reg.group_name) + '</p></div>' +
            '<button class="btn-modern btn-outline" onclick="cancelMyRegistration(' + reg.id + ')">取消报名</button>' +
            '</article>'
        ).join('');
    } catch (err) {
        if (err.status === 401) {
            clearToken();
            updateUserUI();
            return;
        }
        list.innerHTML = '<div class="error-message">我的活动加载失败：' + escapeHtml(err.message) + '</div>';
    }
}

async function cancelMyRegistration(id) {
    if (!window.confirm('确定取消这次报名吗？取消后名额可能会被其他同学获得。')) return;
    try {
        await cancelRegistration(id);
        showToast('报名已取消', 'success');
        await Promise.all([loadActivities(), loadMyRegistrationsPanel()]);
    } catch (err) {
        showToast('无法取消：' + err.message, 'error');
    }
}

// ==================== 社务公示 ====================

async function loadFinanceAndInventory() {
    await Promise.all([loadFinance(), loadInventory()]);
}

async function loadFinance() {
    const summaryEl = document.getElementById('financeSummary');
    const listEl = document.getElementById('financeList');
    if (!summaryEl || !listEl) return;

    try {
        const data = await getPublicFinance();
        const records = data.records || [];

        let totalIncome = 0, totalExpense = 0;
        records.forEach(r => {
            if (r.type === 'income') totalIncome += r.amount;
            else totalExpense += r.amount;
        });
        const balance = totalIncome - totalExpense;

        summaryEl.innerHTML =
            '<div class="finance-item"><span class="finance-label">总收入</span><span class="finance-value income">¥' + totalIncome.toLocaleString() + '</span></div>' +
            '<div class="finance-item"><span class="finance-label">总支出</span><span class="finance-value expense">¥' + totalExpense.toLocaleString() + '</span></div>' +
            '<div class="finance-item total"><span class="finance-label">余额</span><span class="finance-value">¥' + balance.toLocaleString() + '</span></div>';

        if (records.length === 0) {
            listEl.innerHTML = '<div style="text-align:center;color:#999;padding:1rem;">暂无财务记录</div>';
        } else {
            listEl.innerHTML = records.slice(0, 20).map(r =>
                '<div class="finance-record">' +
                '<div class="record-info">' +
                '<span class="record-type ' + r.type + '">' + (r.type === 'income' ? '收入' : '支出') + '</span>' +
                '<span class="record-desc">' + escapeHtml(r.description) + '</span>' +
                '<span class="record-date">' + r.record_date + '</span>' +
                '</div>' +
                '<span class="record-amount ' + r.type + '">' + (r.type === 'income' ? '+' : '-') + '¥' + r.amount.toLocaleString() + '</span>' +
                '</div>'
            ).join('');
        }
    } catch (err) {
        summaryEl.innerHTML = '<div class="error-message">加载失败</div>';
        listEl.innerHTML = '<div class="error-message">加载失败：' + escapeHtml(err.message) + '</div>';
    }
}

async function loadInventory() {
    const listEl = document.getElementById('inventoryList');
    if (!listEl) return;

    try {
        const data = await getInventory();
        const items = data.items || [];

        if (items.length === 0) {
            listEl.innerHTML = '<div style="text-align:center;color:#999;padding:1rem;">暂无物资记录</div>';
            return;
        }

        const icons = { '固定资产': 'package', '消耗品': 'battery', '服装': 'shirt', '奖品类': 'award', '其他': 'box' };
        listEl.innerHTML = items.map(item =>
            '<div class="inventory-item">' +
            '<div class="item-info" style="display:flex; gap:12px; align-items:center;">' +
            '<span class="item-icon" style="background:var(--bg-color); width:36px; height:36px; display:flex; align-items:center; justify-content:center; border-radius:8px; color:var(--primary-color);"><i data-lucide="' + (icons[item.category] || 'box') + '" style="width:18px;height:18px;"></i></span>' +
            '<div>' +
            '<div class="item-name" style="font-weight:500;">' + escapeHtml(item.name) + '</div>' +
            '<div class="item-category" style="font-size:0.85rem; color:var(--text-secondary);">' + escapeHtml(item.category || '') + '</div>' +
            '</div>' +
            '</div>' +
            '<span class="inventory-item-quantity" style="font-weight:600;">' + item.quantity + ' ' + escapeHtml(item.unit || '') + '</span>' +
            '</div>'
        ).join('');
        if(window.lucide) { lucide.createIcons(); }
    } catch (err) {
        listEl.innerHTML = '<div class="error-message">加载失败：' + escapeHtml(err.message) + '</div>';
    }
}

// ==================== 加入申请 ====================

async function handleJoinSubmit(e) {
    e.preventDefault();
    const msgEl = document.getElementById('joinFormMsg');

    const name = document.getElementById('joinName').value.trim();
    const studentId = document.getElementById('joinStudentId').value.trim();
    const email = document.getElementById('joinEmail').value.trim();
    const phone = document.getElementById('joinPhone').value.trim();
    const message = document.getElementById('joinMessage').value.trim();

    if (!name || !studentId || !email || !phone) {
        msgEl.innerHTML = '<div class="error-message">请填写所有必填项（姓名、学号、邮箱、电话）</div>';
        return;
    }

    try {
        await submitApplication({ name, studentId, email, phone, message });
        msgEl.innerHTML = '<div class="success-message">申请已提交，我们会尽快联系您！</div>';
        document.getElementById('joinForm').reset();
    } catch (err) {
        msgEl.innerHTML = '<div class="error-message">提交失败：' + escapeHtml(err.message) + '</div>';
    }
}

// ==================== 工具函数 ====================

function escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function escapeJs(str) {
    return escapeHtml(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

// ==================== 自定义 Toast 通知 ====================
function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    let icon = 'info';
    if (type === 'success') icon = 'check-circle';
    if (type === 'error') icon = 'alert-circle';
    
    toast.innerHTML = `<i data-lucide="${icon}" style="width:18px;height:18px;"></i> <span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);
    
    if (window.lucide) {
        lucide.createIcons({ root: toast });
    }

    // 自动移除
    setTimeout(() => {
        toast.classList.add('fade-out');
        setTimeout(() => {
            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }
        }, 300); // 匹配 CSS 动画时长
    }, 3000);
}
