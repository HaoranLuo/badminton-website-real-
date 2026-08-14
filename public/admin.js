// ==================== 自定义 Toast 通知 (针对后台) ====================
function showToast(message, type = 'info') {
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        document.body.appendChild(container);
    }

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

    setTimeout(() => {
        toast.classList.add('fade-out');
        setTimeout(() => {
            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }
        }, 300);
    }, 3000);
}

// ==================== 管理后台主逻辑 ====================

let currentTab = 'overview';

document.addEventListener('DOMContentLoaded', function() {
    // 权限检查
    if (!isLoggedIn() || !isAdmin()) {
        alert('请先以管理员身份登录！');
        window.location.href = 'index.html';
        return;
    }

    // 显示管理员名和动态身份
    const user = getUser();
    if (user) {
        document.getElementById('adminName').textContent = user.name;
        const roleMap = { 'president': '社长', 'admin': '管理员', 'member': '成员' };
        const subEl = document.getElementById('adminRoleSub');
        if (subEl) {
            subEl.textContent = roleMap[user.role] || user.role;
        }
    }

    // 标签切换
    document.querySelectorAll('.admin-nav-item').forEach(tab => {
        tab.addEventListener('click', function() {
            switchAdminTab(this.dataset.tab);
        });
    });

    // 初始化加载
    loadOverview();
});

function handleLogout() {
    logout();
    window.location.href = 'index.html';
}

// ==================== 标签切换 ====================

function switchAdminTab(tabName) {
    currentTab = tabName;

    document.querySelectorAll('.admin-panel').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.admin-nav-item').forEach(t => t.classList.remove('active'));

    const panel = document.getElementById(tabName);
    if (panel) panel.classList.add('active');
    const tab = document.querySelector('[data-tab="' + tabName + '"]');
    if (tab) tab.classList.add('active');

    // 按需加载
    switch (tabName) {
        case 'overview': loadOverview(); break;
        case 'events': loadAdminEvents(); break;
        case 'registrations': loadAdminRegistrations(); break;
        case 'finance': loadAdminFinance(); break;
        case 'inventory': loadAdminInventory(); break;
        case 'members': loadAdminMembers(); break;
        case 'checkins': loadAdminCheckinsTab(); break;
    }
}

// ==================== 数据概览 ====================

async function loadOverview() {
    try {
        const data = await getStats();
        document.getElementById('statsGrid').innerHTML = `
            <div class="bento-card">
                <div class="bento-card-header"><span>注册会员</span><div class="bento-icon-wrapper blue"><i data-lucide="users"></i></div></div>
                <div class="bento-value">${data.memberCount}</div>
            </div>
            <div class="bento-card">
                <div class="bento-card-header"><span>活动总数</span><div class="bento-icon-wrapper green"><i data-lucide="calendar"></i></div></div>
                <div class="bento-value">${data.eventCount}</div>
            </div>
            <div class="bento-card">
                <div class="bento-card-header"><span>累计报名</span><div class="bento-icon-wrapper orange"><i data-lucide="clipboard-list"></i></div></div>
                <div class="bento-value">${data.registrationCount}</div>
            </div>
            <div class="bento-card">
                <div class="bento-card-header"><span>账户余额</span><div class="bento-icon-wrapper purple"><i data-lucide="wallet"></i></div></div>
                <div class="bento-value">¥${data.balance.toLocaleString()}</div>
            </div>
        `;
        lucide.createIcons({ root: document.getElementById('statsGrid') });

        const events = data.recentEvents || [];
        const tbody = document.getElementById('recentEventsTable');
        if (events.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#999;padding:40px;">暂无活动</td></tr>';
        } else {
            tbody.innerHTML = events.map(ev => {
                const badge = ev.status === 'ended' ? '<span class="badge-pill danger">已结束</span>' :
                              ev.status === 'ongoing' ? '<span class="badge-pill warning">进行中</span>' :
                              '<span class="badge-pill success">报名中</span>';
                const totalCount = ev.groups ? ev.groups.reduce((s, g) => s + g.registration_count, 0) : 0;
                const totalCap = ev.groups ? ev.groups.reduce((s, g) => s + g.capacity, 0) : 0;
                return '<tr>' +
                    '<td style="font-weight:600; color:var(--text-primary);">' + escapeHtml(ev.title) + '</td>' +
                    '<td>' + totalCount + ' 人</td>' +
                    '<td>' + totalCap + '</td>' +
                    '<td>' + badge + '</td>' +
                    '<td style="color:var(--text-secondary);">' + ev.created_at.slice(0, 10) + '</td>' +
                    '</tr>';
            }).join('');
        }
    } catch (err) {
        document.getElementById('statsGrid').innerHTML = '<div class="error-message">加载失败</div>';
    }
}

// ==================== 活动管理 ====================

async function loadAdminEvents() {
    try {
        const data = await getEvents();
        const events = data.events || [];

        const tbody = document.getElementById('adminEventsTable');
        if (events.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#999;padding:40px;">暂无活动</td></tr>';
        } else {
            tbody.innerHTML = events.map(ev => {
                const badge = ev.status === 'ended' ? '<span class="badge-pill danger">已结束</span>' :
                              ev.status === 'ongoing' ? '<span class="badge-pill warning">进行中</span>' :
                              '<span class="badge-pill success">报名中</span>';
                const dateStr = ev.event_date ? new Date(ev.event_date).toLocaleDateString('zh-CN') : '-';
                return '<tr>' +
                    '<td style="font-weight:600;">' + escapeHtml(ev.title) + '</td>' +
                    '<td style="color:var(--text-secondary); max-width:200px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + escapeHtml((ev.description || '')) + '</td>' +
                    '<td>' + escapeHtml(ev.location || '-') + '</td>' +
                    '<td>' + dateStr + '</td>' +
                    '<td>' + badge + '</td>' +
                    '<td><div class="table-actions">' +
                    (ev.status !== 'ended' ? '<button class="btn-modern btn-outline" onclick="showEditEventModal(' + ev.id + ', \'' + escapeJs(ev.title) + '\', \'' + escapeJs(ev.description || '') + '\', \'' + escapeJs(ev.location || '') + '\')"><i data-lucide="edit"></i></button>' +
                     '<button class="btn-modern btn-outline" style="color:#ff9500; border-color:#ff9500;" onclick="endEventHandler(' + ev.id + ')"><i data-lucide="stop-circle"></i></button>' : '') +
                    '<button class="btn-modern btn-success" onclick="showCreateGroupModal(' + ev.id + ')"><i data-lucide="layers"></i></button>' +
                    '<button class="btn-modern btn-danger" onclick="deleteEventHandler(' + ev.id + ', \'' + escapeJs(ev.title) + '\')"><i data-lucide="trash-2"></i></button>' +
                    '</div></td>' +
                    '</tr>';
            }).join('');
        }
        lucide.createIcons({ root: tbody });

        // 分组管理表
        const groupsTbody = document.getElementById('adminGroupsTable');
        const allGroups = [];
        events.forEach(ev => {
            if (ev.groups) {
                ev.groups.forEach(g => {
                    allGroups.push({ ...g, eventTitle: ev.title });
                });
            }
        });
        if (allGroups.length === 0) {
            groupsTbody.innerHTML = '<tr><td colspan="3" style="text-align:center;color:#999;padding:40px;">暂无分组</td></tr>';
        } else {
            groupsTbody.innerHTML = allGroups.map(g =>
                '<tr>' +
                '<td style="font-weight:500;">' + escapeHtml(g.eventTitle) + '</td>' +
                '<td><span class="badge-pill info">' + escapeHtml(g.name) + '</span></td>' +
                '<td><strong>' + (g.registration_count || 0) + '</strong> / ' + g.capacity + '</td>' +
                '</tr>'
            ).join('');
        }
    } catch (err) {
        document.getElementById('adminEventsTable').innerHTML = '<tr><td colspan="6"><div class="error-message">加载失败</div></td></tr>';
    }
}

async function endEventHandler(id) {
    if (!confirm('确定要结束该活动吗？')) return;
    try {
        await endEvent(id);
        showToast('活动已成功结束', 'success');
        loadAdminEvents();
        loadOverview();
    } catch (err) {
        showToast('操作失败：' + err.message, 'error');
    }
}

async function deleteEventHandler(id, title) {
    if (!confirm('确定要删除活动「' + title + '」吗？\n\n该操作会同时删除活动分组、报名记录和签到记录，不可恢复。')) return;
    try {
        await deleteEvent(id);
        showToast('活动已删除', 'success');
        loadAdminEvents();
        loadOverview();
    } catch (err) {
        showToast('操作失败：' + err.message, 'error');
    }
}

function showCreateEventModal() {
    document.getElementById('adminModalTitle').innerHTML = '<i data-lucide="plus-circle" style="vertical-align:middle;margin-right:8px;color:var(--primary-color);"></i>创建新活动';
    document.getElementById('adminModalBody').innerHTML =
        '<div class="form-group"><label>活动名称</label><input type="text" id="eventTitle" placeholder="请输入活动名称"></div>' +
        '<div class="form-group"><label>活动类型</label><select id="eventType" onchange="toggleEventTypeFields()"><option value="weekly">🏸 周常活动</option><option value="competition">🏆 比赛活动</option></select></div>' +
        '<div class="form-group"><label>描述</label><textarea id="eventDesc" rows="3" placeholder="请输入活动描述"></textarea></div>' +
        '<div class="form-group"><label>地点</label><input type="text" id="eventLocation" placeholder="请输入活动地点"></div>' +
        '<div class="form-group"><label>活动时间</label><input type="datetime-local" id="eventDate"></div>' +
        '<div class="form-group"><label>报名开始</label><input type="datetime-local" id="registrationOpensAt"><small>留空表示创建后立即开放</small></div>' +
        '<div class="form-group"><label>报名截止</label><input type="datetime-local" id="registrationClosesAt"></div>' +
        '<div class="form-group"><label>取消报名截止</label><input type="datetime-local" id="cancellationClosesAt"></div>' +
        '<hr style="margin:24px 0;border-color:var(--border-color);">' +
        '<div id="weeklyFields">' +
        '<div class="form-group"><label>🏷️ 签到二维码图片（西浦 Engagement）</label><input type="file" id="eventCheckinQr" accept="image/*"></div>' +
        '</div>' +
        '<div id="competitionFields" style="display:none;">' +
        '<div class="form-group"><label>📝 报名二维码图片（比赛报名入口）</label><input type="file" id="eventRegisterQr" accept="image/*"></div>' +
        '</div>' +
        '<div class="form-group"><label>📱 体育小程序二维码图片</label><input type="file" id="eventMiniprogramQr" accept="image/*"></div>' +
        '<div class="form-group"><label>🔗 小程序 URL Scheme 链接（可选）</label><input type="text" id="eventMiniprogramUrl" placeholder="如：https://wxaurl.cn/xxx"></div>' +
        '<button class="btn-modern btn-primary" style="width:100%;margin-top:16px;" onclick="handleCreateEvent()">创建活动</button>';
    lucide.createIcons();
    document.getElementById('adminModal').classList.add('show');
}

function toggleEventTypeFields() {
    const type = document.getElementById('eventType').value;
    document.getElementById('weeklyFields').style.display = type === 'weekly' ? '' : 'none';
    document.getElementById('competitionFields').style.display = type === 'competition' ? '' : 'none';
}

async function uploadIfSelected(fileInputId, existingUrl) {
    const input = document.getElementById(fileInputId);
    if (input && input.files && input.files.length > 0) {
        const result = await uploadImage(input.files[0]);
        return result.url;
    }
    return existingUrl || null;
}

async function handleCreateEvent() {
    const title = document.getElementById('eventTitle').value.trim();
    const eventType = document.getElementById('eventType').value;
    const description = document.getElementById('eventDesc').value.trim();
    const location = document.getElementById('eventLocation').value.trim();
    const eventDate = document.getElementById('eventDate').value;
    const registrationOpensAt = document.getElementById('registrationOpensAt').value;
    const registrationClosesAt = document.getElementById('registrationClosesAt').value;
    const cancellationClosesAt = document.getElementById('cancellationClosesAt').value;
    const miniprogramUrl = document.getElementById('eventMiniprogramUrl').value.trim();

    if (!title) { showToast('请填写活动名称', 'error'); return; }

    try {
        const checkinQr = eventType === 'weekly' ? await uploadIfSelected('eventCheckinQr', null) : null;
        const registerQr = eventType === 'competition' ? await uploadIfSelected('eventRegisterQr', null) : null;
        const miniprogramQr = await uploadIfSelected('eventMiniprogramQr', null);

        await createEvent({
            title, description, location,
            eventDate: eventDate || null,
            registrationOpensAt: registrationOpensAt || null,
            registrationClosesAt: registrationClosesAt || null,
            cancellationClosesAt: cancellationClosesAt || null,
            eventType,
            checkinQr, registerQr, miniprogramQr,
            miniprogramUrl: miniprogramUrl || null
        });
        showToast('活动创建成功', 'success');
        closeAdminModal();
        loadAdminEvents();
        loadOverview();
    } catch (err) {
        showToast('创建失败：' + err.message, 'error');
    }
}

function showEditEventModal(id, title, description, location) {
    document.getElementById('adminModalTitle').innerHTML = '<i data-lucide="edit" style="vertical-align:middle;margin-right:8px;color:var(--primary-color);"></i>编辑活动';
    document.getElementById('adminModalBody').innerHTML =
        '<div class="form-group"><label>活动名称</label><input type="text" id="editEventTitle" value="' + escapeHtml(title) + '"></div>' +
        '<div class="form-group"><label>描述</label><textarea id="editEventDesc" rows="3">' + escapeHtml(description) + '</textarea></div>' +
        '<div class="form-group"><label>地点</label><input type="text" id="editEventLocation" value="' + escapeHtml(location) + '"></div>' +
        '<button class="btn-modern btn-primary" style="width:100%;margin-top:16px;" onclick="handleEditEvent(' + id + ')">保存更改</button>';
    lucide.createIcons();
    document.getElementById('adminModal').classList.add('show');
}

async function handleEditEvent(id) {
    const title = document.getElementById('editEventTitle').value.trim();
    const description = document.getElementById('editEventDesc').value.trim();
    const location = document.getElementById('editEventLocation').value.trim();

    if (!title) { showToast('请填写活动名称', 'error'); return; }

    try {
        await updateEvent(id, { title, description, location });
        showToast('活动更新成功', 'success');
        closeAdminModal();
        loadAdminEvents();
    } catch (err) {
        showToast('更新失败：' + err.message, 'error');
    }
}

function showCreateGroupModal(eventId) {
    document.getElementById('adminModalTitle').innerHTML = '<i data-lucide="layers" style="vertical-align:middle;margin-right:8px;color:var(--primary-color);"></i>添加活动分组';
    document.getElementById('adminModalBody').innerHTML =
        '<div class="form-group"><label>分组名称</label><input type="text" id="groupName" placeholder="如：新手场、高手场"></div>' +
        '<div class="form-group"><label>容量</label><input type="number" id="groupCapacity" value="20" min="1"></div>' +
        '<button class="btn-modern btn-primary" style="width:100%;margin-top:16px;" onclick="handleCreateGroup(' + eventId + ')">添加分组</button>';
    lucide.createIcons();
    document.getElementById('adminModal').classList.add('show');
}

async function handleCreateGroup(eventId) {
    const name = document.getElementById('groupName').value.trim();
    const capacity = parseInt(document.getElementById('groupCapacity').value);

    if (!name) { showToast('请填写分组名称', 'error'); return; }

    try {
        await createEventGroup(eventId, { name, capacity });
        showToast('分组添加成功', 'success');
        closeAdminModal();
        loadAdminEvents();
    } catch (err) {
        showToast('添加失败：' + err.message, 'error');
    }
}

// ==================== 报名管理 ====================

async function loadAdminRegistrations() {
    try {
        const data = await apiGet('/registrations');
        const registrations = data.registrations || [];
        const tbody = document.getElementById('adminRegistrationsTable');

        if (registrations.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#999;padding:40px;">暂无报名记录</td></tr>';
        } else {
            tbody.innerHTML = registrations.map(r =>
                '<tr>' +
                '<td style="font-weight:500;">' + escapeHtml(r.user_name || '') + '</td>' +
                '<td>' + escapeHtml(r.student_id || '') + '</td>' +
                '<td style="color:var(--text-secondary);">' + escapeHtml(r.college || '') + '</td>' +
                '<td><span class="badge-pill info">' + escapeHtml(r.event_title || '') + '</span></td>' +
                '<td>' + escapeHtml(r.group_name || '') + '</td>' +
                '<td style="color:var(--text-secondary);">' + (r.created_at ? new Date(r.created_at).toLocaleString('zh-CN') : '') + '</td>' +
                '<td><button class="btn-modern btn-danger" onclick="cancelRegHandler(' + r.id + ')"><i data-lucide="x-circle"></i></button></td>' +
                '</tr>'
            ).join('');
            lucide.createIcons({ root: tbody });
        }
    } catch (err) {
        document.getElementById('adminRegistrationsTable').innerHTML = '<tr><td colspan="7"><div class="error-message">加载失败</div></td></tr>';
    }
}

async function cancelRegHandler(id) {
    if (!confirm('确定要取消该报名吗？')) return;
    try {
        await cancelRegistration(id);
        showToast('已取消报名', 'success');
        loadAdminRegistrations();
        loadOverview();
    } catch (err) {
        showToast('操作失败：' + err.message, 'error');
    }
}

// ==================== 财务管理 ====================

async function loadAdminFinance() {
    try {
        const data = await getAllFinance();
        const records = data.records || [];

        let totalIncome = 0, totalExpense = 0;
        records.forEach(r => {
            if (r.type === 'income') totalIncome += r.amount;
            else totalExpense += r.amount;
        });

        document.getElementById('financeStatsGrid').innerHTML = `
            <div class="bento-card">
                <div class="bento-card-header"><span>总收入</span><div class="bento-icon-wrapper green"><i data-lucide="trending-up"></i></div></div>
                <div class="bento-value">¥${totalIncome.toLocaleString()}</div>
            </div>
            <div class="bento-card">
                <div class="bento-card-header"><span>总支出</span><div class="bento-icon-wrapper orange"><i data-lucide="trending-down"></i></div></div>
                <div class="bento-value">¥${totalExpense.toLocaleString()}</div>
            </div>
            <div class="bento-card">
                <div class="bento-card-header"><span>当前余额</span><div class="bento-icon-wrapper blue"><i data-lucide="wallet"></i></div></div>
                <div class="bento-value">¥${(totalIncome - totalExpense).toLocaleString()}</div>
            </div>
        `;
        lucide.createIcons({ root: document.getElementById('financeStatsGrid') });

        const tbody = document.getElementById('adminFinanceTable');
        if (records.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#999;padding:40px;">暂无财务记录</td></tr>';
        } else {
            tbody.innerHTML = records.map(r => {
                const typeBadge = r.type === 'income' ? '<span class="badge-pill success">收入</span>' : '<span class="badge-pill danger">支出</span>';
                const amountColor = r.type === 'income' ? 'color:#34c759;' : 'color:#ff3b30;';
                return '<tr>' +
                    '<td>' + typeBadge + '</td>' +
                    '<td style="' + amountColor + 'font-weight:700;font-size:1.1rem;">' + (r.type === 'income' ? '+' : '-') + '¥' + r.amount.toLocaleString() + '</td>' +
                    '<td>' + escapeHtml(r.description) + '</td>' +
                    '<td style="color:var(--text-secondary);">' + r.record_date + '</td>' +
                    '<td>' + (r.is_public ? '<i data-lucide="eye" style="color:#34c759;"></i>' : '<i data-lucide="eye-off" style="color:var(--text-secondary);"></i>') + '</td>' +
                    '<td><div class="table-actions">' +
                    '<button class="btn-modern btn-outline" onclick="showEditFinanceModal(' + r.id + ', ' + r.amount + ', \'' + escapeJs(r.description) + '\')"><i data-lucide="edit"></i></button>' +
                    '<button class="btn-modern btn-danger" onclick="deleteFinanceHandler(' + r.id + ')"><i data-lucide="trash-2"></i></button>' +
                    '</div></td>' +
                    '</tr>';
            }).join('');
            lucide.createIcons({ root: tbody });
        }
    } catch (err) {
        document.getElementById('adminFinanceTable').innerHTML = '<tr><td colspan="6"><div class="error-message">加载失败</div></td></tr>';
    }
}

function showCreateFinanceModal() {
    document.getElementById('adminModalTitle').innerHTML = '<i data-lucide="plus-circle" style="vertical-align:middle;margin-right:8px;color:var(--primary-color);"></i>添加财务记录';
    document.getElementById('adminModalBody').innerHTML =
        '<div class="form-group"><label>类型</label><select id="finType"><option value="income">收入</option><option value="expense">支出</option></select></div>' +
        '<div class="form-group"><label>金额</label><input type="number" id="finAmount" placeholder="请输入金额" min="0.01" step="0.01"></div>' +
        '<div class="form-group"><label>描述</label><input type="text" id="finDesc" placeholder="请输入描述"></div>' +
        '<div class="form-group"><label>日期</label><input type="date" id="finDate"></div>' +
        '<div class="form-group"><label><input type="checkbox" id="finPublic" checked> 公开（在社务公示中显示）</label></div>' +
        '<button class="btn-modern btn-primary" style="width:100%;margin-top:16px;" onclick="handleCreateFinance()">添加记录</button>';
    lucide.createIcons();
    document.getElementById('adminModal').classList.add('show');
}

async function handleCreateFinance() {
    const type = document.getElementById('finType').value;
    const amount = parseFloat(document.getElementById('finAmount').value);
    const description = document.getElementById('finDesc').value.trim();
    const recordDate = document.getElementById('finDate').value;
    const isPublic = document.getElementById('finPublic').checked ? 1 : 0;

    if (!amount || !description) { showToast('请填写金额和描述', 'error'); return; }

    try {
        await createFinance({ type, amount, description, recordDate: recordDate || new Date().toISOString().slice(0, 10), isPublic });
        showToast('添加成功', 'success');
        closeAdminModal();
        loadAdminFinance();
        loadOverview();
    } catch (err) {
        showToast('添加失败：' + err.message, 'error');
    }
}

async function deleteFinanceHandler(id) {
    if (!confirm('确定要删除该财务记录吗？')) return;
    try {
        await deleteFinance(id);
        showToast('已删除', 'success');
        loadAdminFinance();
        loadOverview();
    } catch (err) {
        showToast('删除失败：' + err.message, 'error');
    }
}

function showEditFinanceModal(id, amount, description) {
    document.getElementById('adminModalTitle').innerHTML = '<i data-lucide="edit" style="vertical-align:middle;margin-right:8px;color:var(--primary-color);"></i>编辑财务记录';
    document.getElementById('adminModalBody').innerHTML =
        '<div class="form-group"><label>金额</label><input type="number" id="editFinAmount" value="' + amount + '" min="0.01" step="0.01"></div>' +
        '<div class="form-group"><label>描述</label><input type="text" id="editFinDesc" value="' + escapeHtml(description) + '"></div>' +
        '<button class="btn-modern btn-primary" style="width:100%;margin-top:16px;" onclick="handleEditFinance(' + id + ')">保存更改</button>';
    lucide.createIcons();
    document.getElementById('adminModal').classList.add('show');
}

async function handleEditFinance(id) {
    const amount = parseFloat(document.getElementById('editFinAmount').value);
    const description = document.getElementById('editFinDesc').value.trim();

    if (!amount || !description) { showToast('请填写金额和描述', 'error'); return; }

    try {
        await updateFinance(id, { amount, description });
        showToast('更新成功', 'success');
        closeAdminModal();
        loadAdminFinance();
    } catch (err) {
        showToast('更新失败：' + err.message, 'error');
    }
}

// ==================== 物资管理 ====================

async function loadAdminInventory() {
    try {
        const data = await getInventory();
        const items = data.items || [];
        const tbody = document.getElementById('adminInventoryTable');

        if (items.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#999;padding:40px;">暂无物资</td></tr>';
        } else {
            const catBadge = { '固定资产': 'info', '消耗品': 'warning', '服装': 'info', '奖品类': 'success', '其他': 'info' };
            tbody.innerHTML = items.map(item =>
                '<tr>' +
                '<td style="font-weight:600;">' + escapeHtml(item.name) + '</td>' +
                '<td><span class="badge-pill ' + (catBadge[item.category] || 'info') + '">' + escapeHtml(item.category || '') + '</span></td>' +
                '<td style="font-weight:700;font-size:1.2rem;color:var(--primary-color);">' + item.quantity + '</td>' +
                '<td style="color:var(--text-secondary);">' + escapeHtml(item.unit || '') + '</td>' +
                '<td style="color:var(--text-secondary);">' + escapeHtml(item.description || '') + '</td>' +
                '<td><div class="table-actions">' +
                '<button class="btn-modern btn-outline" onclick="showEditInventoryModal(' + item.id + ', ' + item.quantity + ', \'' + escapeJs(item.name) + '\')"><i data-lucide="edit"></i></button>' +
                '<button class="btn-modern btn-danger" onclick="deleteInventoryHandler(' + item.id + ')"><i data-lucide="trash-2"></i></button>' +
                '</div></td>' +
                '</tr>'
            ).join('');
            lucide.createIcons({ root: tbody });
        }
    } catch (err) {
        document.getElementById('adminInventoryTable').innerHTML = '<tr><td colspan="6"><div class="error-message">加载失败</div></td></tr>';
    }
}

function showCreateInventoryModal() {
    document.getElementById('adminModalTitle').innerHTML = '<i data-lucide="box" style="vertical-align:middle;margin-right:8px;color:var(--primary-color);"></i>添加入库物资';
    document.getElementById('adminModalBody').innerHTML =
        '<div class="form-group"><label>物资名称</label><input type="text" id="invName" placeholder="请输入物资名称"></div>' +
        '<div class="form-group"><label>类别</label><select id="invCategory"><option>固定资产</option><option>消耗品</option><option>服装</option><option>奖品类</option><option>其他</option></select></div>' +
        '<div class="form-group"><label>数量</label><input type="number" id="invQuantity" value="1" min="0"></div>' +
        '<div class="form-group"><label>单位</label><input type="text" id="invUnit" placeholder="如：支、个、件"></div>' +
        '<div class="form-group"><label>描述</label><input type="text" id="invDesc" placeholder="请输入描述"></div>' +
        '<button class="btn-modern btn-primary" style="width:100%;margin-top:16px;" onclick="handleCreateInventory()">确定入库</button>';
    lucide.createIcons();
    document.getElementById('adminModal').classList.add('show');
}

async function handleCreateInventory() {
    const name = document.getElementById('invName').value.trim();
    const category = document.getElementById('invCategory').value;
    const quantity = parseInt(document.getElementById('invQuantity').value);
    const unit = document.getElementById('invUnit').value.trim();
    const description = document.getElementById('invDesc').value.trim();

    if (!name) { showToast('请填写物资名称', 'error'); return; }

    try {
        await createInventory({ name, category, quantity, unit, description });
        showToast('添加成功', 'success');
        closeAdminModal();
        loadAdminInventory();
    } catch (err) {
        showToast('添加失败：' + err.message, 'error');
    }
}

async function deleteInventoryHandler(id) {
    if (!confirm('确定要删除该物资吗？')) return;
    try {
        await deleteInventory(id);
        showToast('已删除', 'success');
        loadAdminInventory();
    } catch (err) {
        showToast('删除失败：' + err.message, 'error');
    }
}

function showEditInventoryModal(id, quantity, name) {
    document.getElementById('adminModalTitle').innerHTML = '<i data-lucide="edit" style="vertical-align:middle;margin-right:8px;color:var(--primary-color);"></i>编辑物资库存';
    document.getElementById('adminModalBody').innerHTML =
        '<div class="form-group"><label>物资名称</label><input type="text" id="editInvName" value="' + escapeHtml(name) + '"></div>' +
        '<div class="form-group"><label>当前库存数量</label><input type="number" id="editInvQuantity" value="' + quantity + '" min="0"></div>' +
        '<button class="btn-modern btn-primary" style="width:100%;margin-top:16px;" onclick="handleEditInventory(' + id + ')">保存更改</button>';
    lucide.createIcons();
    document.getElementById('adminModal').classList.add('show');
}

async function handleEditInventory(id) {
    const quantity = parseInt(document.getElementById('editInvQuantity').value);
    const name = document.getElementById('editInvName').value.trim();

    if (!name || isNaN(quantity)) { showToast('请填写完整的名称和数量', 'error'); return; }

    try {
        await updateInventory(id, { quantity, name });
        showToast('更新成功', 'success');
        closeAdminModal();
        loadAdminInventory();
    } catch (err) {
        showToast('更新失败：' + err.message, 'error');
    }
}

// ==================== 会员管理 ====================

async function loadAdminMembers() {
    try {
        const data = await getMembers();
        const members = data.members || [];
        const tbody = document.getElementById('adminMembersTable');

        if (members.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#999;padding:40px;">暂无会员</td></tr>';
        } else {
            const roleMap = { 'president': '社长', 'admin': '管理员', 'member': '成员' };
            const roleBadge = { 'president': 'success', 'admin': 'info', 'member': 'warning' };
            tbody.innerHTML = members.map(m =>
                '<tr>' +
                '<td style="font-weight:600;">' + escapeHtml(m.name) + '</td>' +
                '<td>' + escapeHtml(m.student_id) + '</td>' +
                '<td style="color:var(--text-secondary);">' + escapeHtml(m.college || '-') + '</td>' +
                '<td style="color:var(--text-secondary);">' + escapeHtml(m.email || '-') + '</td>' +
                '<td><span class="badge-pill ' + (roleBadge[m.role] || 'info') + '">' + (roleMap[m.role] || m.role) + '</span></td>' +
                '<td style="color:var(--text-secondary);">' + (m.created_at ? m.created_at.slice(0, 10) : '') + '</td>' +
                '<td><div class="table-actions">' +
                '<button class="btn-modern btn-outline" onclick="showEditMemberModal(' + m.id + ', \'' + escapeJs(m.name) + '\', \'' + escapeJs(m.email || '') + '\', \'' + escapeJs(m.phone || '') + '\', \'' + escapeJs(m.college || '') + '\', \'' + escapeJs(m.role) + '\')"><i data-lucide="edit"></i></button>' +
                '<button class="btn-modern btn-danger" onclick="deleteMemberHandler(' + m.id + ', \'' + escapeJs(m.name) + '\')"><i data-lucide="trash-2"></i></button>' +
                '</div></td>' +
                '</tr>'
            ).join('');
            lucide.createIcons({ root: tbody });
        }
    } catch (err) {
        document.getElementById('adminMembersTable').innerHTML = '<tr><td colspan="7"><div class="error-message">加载失败</div></td></tr>';
    }
}

function showEditMemberModal(id, name, email, phone, college, role) {
    document.getElementById('adminModalTitle').innerHTML = '<i data-lucide="user-cog" style="vertical-align:middle;margin-right:8px;color:var(--primary-color);"></i>编辑成员资料';
    document.getElementById('adminModalBody').innerHTML =
        '<div class="form-group"><label>姓名</label><input type="text" id="editMemberName" value="' + escapeHtml(name) + '"></div>' +
        '<div class="form-group"><label>邮箱</label><input type="email" id="editMemberEmail" value="' + escapeHtml(email) + '"></div>' +
        '<div class="form-group"><label>电话</label><input type="text" id="editMemberPhone" value="' + escapeHtml(phone) + '"></div>' +
        '<div class="form-group"><label>学院</label><input type="text" id="editMemberCollege" value="' + escapeHtml(college) + '"></div>' +
        '<div class="form-group"><label>角色权限</label><select id="editMemberRole"><option value="member"' + (role === 'member' ? ' selected' : '') + '>成员</option><option value="admin"' + (role === 'admin' ? ' selected' : '') + '>管理员</option><option value="president"' + (role === 'president' ? ' selected' : '') + '>社长</option></select></div>' +
        '<button class="btn-modern btn-primary" style="width:100%;margin-top:16px;" onclick="handleEditMember(' + id + ')">保存更改</button>';
    lucide.createIcons();
    document.getElementById('adminModal').classList.add('show');
}

async function handleEditMember(id) {
    const name = document.getElementById('editMemberName').value.trim();
    const email = document.getElementById('editMemberEmail').value.trim();
    const phone = document.getElementById('editMemberPhone').value.trim();
    const college = document.getElementById('editMemberCollege').value.trim();
    const role = document.getElementById('editMemberRole').value;

    if (!name) { showToast('请填写姓名', 'error'); return; }

    try {
        await updateMember(id, { name, email, phone, college, role });
        showToast('资料更新成功', 'success');
        closeAdminModal();
        loadAdminMembers();
    } catch (err) {
        showToast('编辑失败：' + err.message, 'error');
    }
}

async function deleteMemberHandler(id, name) {
    if (!confirm('确定要删除成员「' + name + '」吗？\n\n该操作会同时删除该成员的报名记录、签到记录等数据。')) return;
    try {
        await deleteMember(id);
        showToast('成员已移除', 'success');
        loadAdminMembers();
    } catch (err) {
        showToast('删除失败：' + err.message, 'error');
    }
}

// ==================== 签到管理 ====================

async function loadAdminCheckinsTab() {
    // 填充活动下拉
    try {
        const data = await getEvents();
        const events = data.events || [];
        const select = document.getElementById('checkinEventSelect');
        select.innerHTML = '<option value="">-- 请选择活动 --</option>' +
            events.map(ev => '<option value="' + ev.id + '">' + escapeHtml(ev.title) + ' (' + (ev.status === 'ended' ? '已结束' : ev.status === 'ongoing' ? '进行中' : '报名中') + ')</option>').join('');
    } catch (err) {
        document.getElementById('checkinEventSelect').innerHTML = '<option value="">加载失败</option>';
    }

    loadAdminLeaderboard();
}

async function loadAdminCheckins() {
    const eventId = document.getElementById('checkinEventSelect').value;
    const tbody = document.getElementById('adminCheckinsTable');
    const infoEl = document.getElementById('eventCheckinInfo');
    const lotteryEl = document.getElementById('lotterySection');

    if (!eventId) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-secondary);padding:40px;">请先选择活动以查看签到名单</td></tr>';
        infoEl.innerHTML = '';
        lotteryEl.innerHTML = '<i data-lucide="gift" style="width:48px; height:48px; color:var(--border-color); margin-bottom:16px;"></i><p style="color:var(--text-secondary);">请先选择活动并查看签到名单</p>';
        lucide.createIcons({ root: lotteryEl });
        return;
    }

    try {
        const data = await getEventCheckins(eventId);
        infoEl.innerHTML = '当前活动：<strong>' + escapeHtml(data.event.title) + '</strong> | 实到人数：<strong>' + data.checkinCount + '</strong> 人';

        if (data.checkins.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-secondary);padding:40px;">暂无同学签到</td></tr>';
        } else {
            tbody.innerHTML = data.checkins.map(c =>
                '<tr>' +
                '<td style="font-weight:500;">' + escapeHtml(c.name) + '</td>' +
                '<td>' + escapeHtml(c.student_id) + '</td>' +
                '<td style="color:var(--text-secondary);">' + escapeHtml(c.college || '-') + '</td>' +
                '<td style="color:var(--text-secondary);">' + (c.checked_in_at ? new Date(c.checked_in_at).toLocaleString('zh-CN') : '') + '</td>' +
                '</tr>'
            ).join('');
        }

        // 抽奖区域
        if (data.lotteryWinner) {
            lotteryEl.innerHTML =
                '<div style="background:var(--bg-alt); padding:24px; border-radius:var(--radius-lg); border:1px solid var(--border-color);">' +
                '<h4 style="margin-bottom:16px; color:var(--primary-color); display:flex; align-items:center; justify-content:center; gap:8px;"><i data-lucide="check-circle"></i> 红包已抽取</h4>' +
                '<div style="font-size:2.5rem; margin-bottom:8px;">🏆</div>' +
                '<div style="font-weight:700; font-size:1.5rem;">' + escapeHtml(data.lotteryWinner.name) + '</div>' +
                '<div style="color:var(--text-secondary); margin-bottom:12px;">' + escapeHtml(data.lotteryWinner.student_id) + '</div>' +
                '<div style="font-size:0.8rem; color:var(--text-secondary);">抽取时间：' + new Date(data.lotteryWinner.drawn_at).toLocaleString('zh-CN') + '</div>' +
                '</div>';
            lucide.createIcons({ root: lotteryEl });
        } else if (data.event.status === 'ended' && data.checkinCount > 0) {
            lotteryEl.innerHTML =
                '<i data-lucide="gift" style="width:48px; height:48px; color:#ff3b30; margin-bottom:16px;"></i>' +
                '<p style="margin-bottom:24px;">签到池人数：<strong>' + data.checkinCount + '</strong> 人</p>' +
                '<button class="btn-modern btn-danger" style="width:100%; padding:12px;" onclick="drawLotteryHandler(' + eventId + ')"><i data-lucide="play"></i> 立即抽取红包</button>';
            lucide.createIcons({ root: lotteryEl });
        } else if (data.event.status !== 'ended') {
            lotteryEl.innerHTML = '<i data-lucide="lock" style="width:48px; height:48px; color:var(--border-color); margin-bottom:16px;"></i><p style="color:var(--text-secondary);">活动结束后才能开启抽奖</p>';
            lucide.createIcons({ root: lotteryEl });
        } else {
            lotteryEl.innerHTML = '<i data-lucide="alert-circle" style="width:48px; height:48px; color:var(--border-color); margin-bottom:16px;"></i><p style="color:var(--text-secondary);">无人签到，无法抽奖</p>';
            lucide.createIcons({ root: lotteryEl });
        }
    } catch (err) {
        tbody.innerHTML = '<tr><td colspan="4"><div class="error-message">加载失败：' + escapeHtml(err.message) + '</div></td></tr>';
    }
}

async function drawLotteryHandler(eventId) {
    if (!confirm('确定要抽取红包吗？将从已签到的同学中随机选出一位中奖者。')) return;
    try {
        const result = await drawLottery(eventId);
        showToast('🎉 中奖者产生！' + result.winner.name, 'success');
        loadAdminCheckins();
    } catch (err) {
        showToast('抽奖失败：' + err.message, 'error');
    }
}

async function loadAdminLeaderboard() {
    const tbody = document.getElementById('checkinLeaderboardTable');
    if (!tbody) return;

    try {
        const data = await getCheckinLeaderboard();
        const list = data.leaderboard || [];

        if (list.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-secondary);padding:40px;">暂无排名数据</td></tr>';
            return;
        }

        const medals = ['🥇', '🥈', '🥉'];
        tbody.innerHTML = list.map((item, i) =>
            '<tr>' +
            '<td style="font-size:1.2rem;">' + (medals[i] || `<span style="display:inline-block;width:24px;height:24px;background:var(--bg-alt);border-radius:50%;text-align:center;line-height:24px;font-size:0.8rem;">${i+1}</span>`) + '</td>' +
            '<td style="font-weight:600;">' + escapeHtml(item.name) + '</td>' +
            '<td>' + escapeHtml(item.student_id) + '</td>' +
            '<td style="color:var(--text-secondary);">' + escapeHtml(item.college || '-') + '</td>' +
            '<td style="font-weight:700;color:var(--primary-color);font-size:1.1rem;">' + item.checkin_count + ' <span style="font-size:0.8rem;color:var(--text-secondary);font-weight:normal;">次</span></td>' +
            '</tr>'
        ).join('');
    } catch (err) {
        tbody.innerHTML = '<tr><td colspan="5"><div class="error-message">加载失败</div></td></tr>';
    }
}

// ==================== Modal ====================

function closeAdminModal() {
    document.getElementById('adminModal').classList.remove('show');
    document.getElementById('adminModalMsg').innerHTML = '';
}

// ==================== 批量导入社员 ====================

async function handleBulkUpload(input) {
    const file = input.files[0];
    if (!file) return;

    const resultEl = document.getElementById('bulkUploadResult');
    resultEl.innerHTML = '<div style="padding:16px;background:var(--bg-alt);border-radius:var(--radius-md);margin-bottom:16px;display:flex;align-items:center;gap:12px;"><i data-lucide="loader-2" class="spin"></i> 正在导入，请稍候...</div>';
    lucide.createIcons({ root: resultEl });

    try {
        const data = await bulkUploadMembers(file);
        let html = '<div style="padding:16px;background:#e8f5e9;border:1px solid #c8e6c9;border-radius:var(--radius-md);margin-bottom:16px;">';
        html += '<strong style="color:#2e7d32;display:flex;align-items:center;gap:8px;"><i data-lucide="check-circle"></i> ' + data.message + '</strong>';
        
        if (data.skipped.length > 0 || data.errors.length > 0) {
            html += '<div style="margin-top:12px;font-size:0.85rem;max-height:150px;overflow-y:auto;border-top:1px solid #c8e6c9;padding-top:12px;">';
            data.skipped.forEach(s => {
                html += '<div style="color:#e65100;margin-bottom:4px;">⚠ 第' + s.row + '行：' + escapeHtml(s.name) + '（' + escapeHtml(s.studentId) + '）— ' + escapeHtml(s.reason) + '</div>';
            });
            data.errors.forEach(e => {
                html += '<div style="color:#d32f2f;margin-bottom:4px;">❌ 第' + e.row + '行：' + escapeHtml(e.name) + ' — ' + escapeHtml(e.reason) + '</div>';
            });
            html += '</div>';
        }
        html += '</div>';
        resultEl.innerHTML = html;
        lucide.createIcons({ root: resultEl });

        loadAdminMembers();
    } catch (err) {
        resultEl.innerHTML = '<div style="padding:16px;background:#ffebee;border:1px solid #ffcdd2;color:#c62828;border-radius:var(--radius-md);margin-bottom:16px;display:flex;align-items:center;gap:8px;"><i data-lucide="alert-circle"></i> 导入失败：' + escapeHtml(err.message) + '</div>';
        lucide.createIcons({ root: resultEl });
    }

    input.value = '';
}

function downloadMemberTemplate() {
    // 用 CSV 格式生成模板（Excel 可直接打开）
    const header = '姓名,学号,邮箱,电话,学院';
    const example = '张三,2024001,zhang@example.com,13900001111,计算机学院\n李四,2024002,li@example.com,13900002222,商学院';
    const csv = '\uFEFF' + header + '\n' + example; // BOM for Excel

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '社员批量导入模板.csv';
    a.click();
    URL.revokeObjectURL(url);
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
