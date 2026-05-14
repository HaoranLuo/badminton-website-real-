// ==================== 管理后台主逻辑 ====================

let currentTab = 'overview';

document.addEventListener('DOMContentLoaded', function() {
    // 权限检查
    if (!isLoggedIn() || !isAdmin()) {
        alert('请先以管理员身份登录！');
        window.location.href = 'index.html';
        return;
    }

    // 显示管理员名
    const user = getUser();
    if (user) {
        document.getElementById('adminName').textContent = user.name + ' (' + (user.role === 'president' ? '社长' : '管理员') + ')';
    }

    // 标签切换
    document.querySelectorAll('.admin-tab').forEach(tab => {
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
    document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));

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
        document.getElementById('statsGrid').innerHTML =
            '<div class="stat-card"><div class="stat-icon">👥</div><div class="stat-value">' + data.memberCount + '</div><div class="stat-label">注册会员</div></div>' +
            '<div class="stat-card"><div class="stat-icon">🏸</div><div class="stat-value">' + data.eventCount + '</div><div class="stat-label">活动总数</div></div>' +
            '<div class="stat-card"><div class="stat-icon">📋</div><div class="stat-value">' + data.registrationCount + '</div><div class="stat-label">累计报名</div></div>' +
            '<div class="stat-card"><div class="stat-icon">💰</div><div class="stat-value">¥' + data.balance.toLocaleString() + '</div><div class="stat-label">账户余额</div></div>';

        const events = data.recentEvents || [];
        const tbody = document.getElementById('recentEventsTable');
        if (events.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#999;">暂无活动</td></tr>';
        } else {
            tbody.innerHTML = events.map(ev => {
                const badge = ev.status === 'ended' ? '<span class="badge badge-danger">已结束</span>' :
                              ev.status === 'ongoing' ? '<span class="badge badge-warning">进行中</span>' :
                              '<span class="badge badge-success">报名中</span>';
                const totalCount = ev.groups ? ev.groups.reduce((s, g) => s + g.registration_count, 0) : 0;
                const totalCap = ev.groups ? ev.groups.reduce((s, g) => s + g.capacity, 0) : 0;
                return '<tr>' +
                    '<td>' + escapeHtml(ev.title) + '</td>' +
                    '<td>' + totalCount + '</td>' +
                    '<td>' + totalCap + '</td>' +
                    '<td>' + badge + '</td>' +
                    '<td>' + ev.created_at.slice(0, 10) + '</td>' +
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
            tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#999;">暂无活动</td></tr>';
        } else {
            tbody.innerHTML = events.map(ev => {
                const badge = ev.status === 'ended' ? '<span class="badge badge-danger">已结束</span>' :
                              ev.status === 'ongoing' ? '<span class="badge badge-warning">进行中</span>' :
                              '<span class="badge badge-success">报名中</span>';
                const groupCount = ev.groups ? ev.groups.length : 0;
                const dateStr = ev.event_date ? new Date(ev.event_date).toLocaleDateString('zh-CN') : '-';
                return '<tr>' +
                    '<td>' + escapeHtml(ev.title) + '</td>' +
                    '<td>' + escapeHtml((ev.description || '').substring(0, 30)) + '</td>' +
                    '<td>' + escapeHtml(ev.location || '-') + '</td>' +
                    '<td>' + dateStr + '</td>' +
                    '<td>' + groupCount + '个</td>' +
                    '<td>' + badge + '</td>' +
                    '<td>' +
                    (ev.status !== 'ended' ? '<button class="btn-small btn-edit" onclick="showEditEventModal(' + ev.id + ')">编辑</button>' +
                     '<button class="btn-small btn-reject" onclick="endEventHandler(' + ev.id + ')">结束</button>' : '') +
                    '<button class="btn-small" style="background:#4caf50;color:white;" onclick="showCreateGroupModal(' + ev.id + ')">+分组</button>' +
                    '<button class="btn-small" style="background:#f44336;color:white;" onclick="deleteEventHandler(' + ev.id + ', \'' + escapeHtml(ev.title) + '\')">删除</button>' +
                    '</td>' +
                    '</tr>';
            }).join('');
        }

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
            groupsTbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#999;">暂无分组</td></tr>';
        } else {
            groupsTbody.innerHTML = allGroups.map(g =>
                '<tr>' +
                '<td>' + escapeHtml(g.eventTitle) + '</td>' +
                '<td>' + escapeHtml(g.name) + '</td>' +
                '<td>' + (g.registration_count || 0) + '/' + g.capacity + '</td>' +
                '<td></td>' +
                '</tr>'
            ).join('');
        }
    } catch (err) {
        document.getElementById('adminEventsTable').innerHTML = '<tr><td colspan="7"><div class="error-message">加载失败</div></td></tr>';
    }
}

async function endEventHandler(id) {
    if (!confirm('确定要结束该活动吗？')) return;
    try {
        await endEvent(id);
        alert('活动已结束');
        loadAdminEvents();
        loadOverview();
    } catch (err) {
        alert('操作失败：' + err.message);
    }
}

async function deleteEventHandler(id, title) {
    if (!confirm('确定要删除活动「' + title + '」吗？\n\n该操作会同时删除活动分组、报名记录和签到记录，不可恢复。')) return;
    try {
        await deleteEvent(id);
        alert('活动已删除');
        loadAdminEvents();
        loadOverview();
    } catch (err) {
        alert('操作失败：' + err.message);
    }
}

function showCreateEventModal() {
    document.getElementById('adminModalTitle').textContent = '创建新活动';
    document.getElementById('adminModalBody').innerHTML =
        '<div class="form-group"><label>活动名称</label><input type="text" id="eventTitle" placeholder="请输入活动名称"></div>' +
        '<div class="form-group"><label>活动类型</label><select id="eventType" onchange="toggleEventTypeFields()"><option value="weekly">🏸 周常活动</option><option value="competition">🏆 比赛活动</option></select></div>' +
        '<div class="form-group"><label>描述</label><textarea id="eventDesc" rows="3" placeholder="请输入活动描述"></textarea></div>' +
        '<div class="form-group"><label>地点</label><input type="text" id="eventLocation" placeholder="请输入活动地点"></div>' +
        '<div class="form-group"><label>活动时间</label><input type="datetime-local" id="eventDate"></div>' +
        '<hr style="margin:15px 0;border-color:#eee;">' +
        '<div id="weeklyFields">' +
        '<div class="form-group"><label>🏷️ 签到二维码图片（西浦 Engagement）</label><input type="file" id="eventCheckinQr" accept="image/*"></div>' +
        '</div>' +
        '<div id="competitionFields" style="display:none;">' +
        '<div class="form-group"><label>📝 报名二维码图片（比赛报名入口）</label><input type="file" id="eventRegisterQr" accept="image/*"></div>' +
        '</div>' +
        '<div class="form-group"><label>📱 体育小程序二维码图片</label><input type="file" id="eventMiniprogramQr" accept="image/*"></div>' +
        '<div class="form-group"><label>🔗 小程序 URL Scheme 链接（可选）</label><input type="text" id="eventMiniprogramUrl" placeholder="如：https://wxaurl.cn/xxx"></div>' +
        '<button class="submit-button" onclick="handleCreateEvent()">创建活动</button>';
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
    const miniprogramUrl = document.getElementById('eventMiniprogramUrl').value.trim();

    if (!title) { alert('请填写活动名称'); return; }

    try {
        const checkinQr = eventType === 'weekly' ? await uploadIfSelected('eventCheckinQr', null) : null;
        const registerQr = eventType === 'competition' ? await uploadIfSelected('eventRegisterQr', null) : null;
        const miniprogramQr = await uploadIfSelected('eventMiniprogramQr', null);

        await createEvent({
            title, description, location,
            eventDate: eventDate || null,
            eventType,
            checkinQr, registerQr, miniprogramQr,
            miniprogramUrl: miniprogramUrl || null
        });
        closeAdminModal();
        loadAdminEvents();
        loadOverview();
    } catch (err) {
        alert('创建失败：' + err.message);
    }
}

function showEditEventModal(id) {
    // 简化版：直接用 prompt
    const title = prompt('修改活动名称：');
    if (title === null) return;
    const description = prompt('修改活动描述：');
    if (description === null) return;
    const location = prompt('修改活动地点：');
    if (location === null) return;

    updateEvent(id, { title, description, location }).then(() => {
        alert('更新成功');
        loadAdminEvents();
    }).catch(err => alert('更新失败：' + err.message));
}

function showCreateGroupModal(eventId) {
    document.getElementById('adminModalTitle').textContent = '添加活动分组';
    document.getElementById('adminModalBody').innerHTML =
        '<div class="form-group"><label>分组名称</label><input type="text" id="groupName" placeholder="如：新手场、高手场"></div>' +
        '<div class="form-group"><label>容量</label><input type="number" id="groupCapacity" value="20" min="1"></div>' +
        '<button class="submit-button" onclick="handleCreateGroup(' + eventId + ')">添加分组</button>';
    document.getElementById('adminModal').classList.add('show');
}

async function handleCreateGroup(eventId) {
    const name = document.getElementById('groupName').value.trim();
    const capacity = parseInt(document.getElementById('groupCapacity').value);

    if (!name) { alert('请填写分组名称'); return; }

    try {
        await createEventGroup(eventId, { name, capacity });
        closeAdminModal();
        loadAdminEvents();
    } catch (err) {
        alert('添加失败：' + err.message);
    }
}

// ==================== 报名管理 ====================

async function loadAdminRegistrations() {
    try {
        const data = await apiGet('/registrations');
        const registrations = data.registrations || [];
        const tbody = document.getElementById('adminRegistrationsTable');

        if (registrations.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#999;">暂无报名记录</td></tr>';
        } else {
            tbody.innerHTML = registrations.map(r =>
                '<tr>' +
                '<td>' + escapeHtml(r.user_name || '') + '</td>' +
                '<td>' + escapeHtml(r.student_id || '') + '</td>' +
                '<td>' + escapeHtml(r.college || '') + '</td>' +
                '<td>' + escapeHtml(r.event_title || '') + '</td>' +
                '<td>' + escapeHtml(r.group_name || '') + '</td>' +
                '<td>' + (r.created_at ? new Date(r.created_at).toLocaleString('zh-CN') : '') + '</td>' +
                '<td><button class="btn-small btn-reject" onclick="cancelRegHandler(' + r.id + ')">取消报名</button></td>' +
                '</tr>'
            ).join('');
        }
    } catch (err) {
        document.getElementById('adminRegistrationsTable').innerHTML = '<tr><td colspan="7"><div class="error-message">加载失败</div></td></tr>';
    }
}

async function cancelRegHandler(id) {
    if (!confirm('确定要取消该报名吗？')) return;
    try {
        await cancelRegistration(id);
        alert('已取消');
        loadAdminRegistrations();
        loadOverview();
    } catch (err) {
        alert('操作失败：' + err.message);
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

        document.getElementById('financeStatsGrid').innerHTML =
            '<div class="stat-card"><div class="stat-icon">💵</div><div class="stat-value">¥' + totalIncome.toLocaleString() + '</div><div class="stat-label">总收入</div></div>' +
            '<div class="stat-card"><div class="stat-icon">💸</div><div class="stat-value">¥' + totalExpense.toLocaleString() + '</div><div class="stat-label">总支出</div></div>' +
            '<div class="stat-card"><div class="stat-icon">💰</div><div class="stat-value">¥' + (totalIncome - totalExpense).toLocaleString() + '</div><div class="stat-label">当前余额</div></div>';

        const tbody = document.getElementById('adminFinanceTable');
        if (records.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#999;">暂无财务记录</td></tr>';
        } else {
            tbody.innerHTML = records.map(r => {
                const typeBadge = r.type === 'income' ? '<span class="badge badge-success">收入</span>' : '<span class="badge badge-danger">支出</span>';
                const amountColor = r.type === 'income' ? 'color:#4caf50;' : 'color:#f44336;';
                return '<tr>' +
                    '<td>' + typeBadge + '</td>' +
                    '<td style="' + amountColor + 'font-weight:600;">' + (r.type === 'income' ? '+' : '-') + '¥' + r.amount.toLocaleString() + '</td>' +
                    '<td>' + escapeHtml(r.description) + '</td>' +
                    '<td>' + r.record_date + '</td>' +
                    '<td>' + (r.is_public ? '<span class="badge badge-success">是</span>' : '<span class="badge badge-warning">否</span>') + '</td>' +
                    '<td>' +
                    '<button class="btn-small btn-edit" onclick="editFinanceHandler(' + r.id + ')">编辑</button>' +
                    '<button class="btn-small btn-reject" onclick="deleteFinanceHandler(' + r.id + ')">删除</button>' +
                    '</td>' +
                    '</tr>';
            }).join('');
        }
    } catch (err) {
        document.getElementById('adminFinanceTable').innerHTML = '<tr><td colspan="6"><div class="error-message">加载失败</div></td></tr>';
    }
}

function showCreateFinanceModal() {
    document.getElementById('adminModalTitle').textContent = '添加财务记录';
    document.getElementById('adminModalBody').innerHTML =
        '<div class="form-group"><label>类型</label><select id="finType"><option value="income">收入</option><option value="expense">支出</option></select></div>' +
        '<div class="form-group"><label>金额</label><input type="number" id="finAmount" placeholder="请输入金额" min="0.01" step="0.01"></div>' +
        '<div class="form-group"><label>描述</label><input type="text" id="finDesc" placeholder="请输入描述"></div>' +
        '<div class="form-group"><label>日期</label><input type="date" id="finDate"></div>' +
        '<div class="form-group"><label><input type="checkbox" id="finPublic" checked> 公开（在社务公示中显示）</label></div>' +
        '<button class="submit-button" onclick="handleCreateFinance()">添加记录</button>';
    document.getElementById('adminModal').classList.add('show');
}

async function handleCreateFinance() {
    const type = document.getElementById('finType').value;
    const amount = parseFloat(document.getElementById('finAmount').value);
    const description = document.getElementById('finDesc').value.trim();
    const recordDate = document.getElementById('finDate').value;
    const isPublic = document.getElementById('finPublic').checked ? 1 : 0;

    if (!amount || !description) { alert('请填写金额和描述'); return; }

    try {
        await createFinance({ type, amount, description, recordDate: recordDate || new Date().toISOString().slice(0, 10), isPublic });
        closeAdminModal();
        loadAdminFinance();
        loadOverview();
    } catch (err) {
        alert('添加失败：' + err.message);
    }
}

async function deleteFinanceHandler(id) {
    if (!confirm('确定要删除该财务记录吗？')) return;
    try {
        await deleteFinance(id);
        loadAdminFinance();
        loadOverview();
    } catch (err) {
        alert('删除失败：' + err.message);
    }
}

function editFinanceHandler(id) {
    const amount = prompt('修改金额：');
    if (amount === null) return;
    const description = prompt('修改描述：');
    if (description === null) return;

    updateFinance(id, { amount: parseFloat(amount), description }).then(() => {
        alert('更新成功');
        loadAdminFinance();
    }).catch(err => alert('更新失败：' + err.message));
}

// ==================== 物资管理 ====================

async function loadAdminInventory() {
    try {
        const data = await getInventory();
        const items = data.items || [];
        const tbody = document.getElementById('adminInventoryTable');

        if (items.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#999;">暂无物资</td></tr>';
        } else {
            const catBadge = { '固定资产': 'badge-info', '消耗品': 'badge-warning', '服装': 'badge-info', '奖品类': 'badge-info', '其他': 'badge-info' };
            tbody.innerHTML = items.map(item =>
                '<tr>' +
                '<td>' + escapeHtml(item.name) + '</td>' +
                '<td><span class="badge ' + (catBadge[item.category] || 'badge-info') + '">' + escapeHtml(item.category || '') + '</span></td>' +
                '<td style="font-weight:600;font-size:1.1rem;">' + item.quantity + '</td>' +
                '<td>' + escapeHtml(item.unit || '') + '</td>' +
                '<td>' + escapeHtml(item.description || '') + '</td>' +
                '<td>' +
                '<button class="btn-small btn-edit" onclick="editInventoryHandler(' + item.id + ')">编辑</button>' +
                '<button class="btn-small btn-reject" onclick="deleteInventoryHandler(' + item.id + ')">删除</button>' +
                '</td>' +
                '</tr>'
            ).join('');
        }
    } catch (err) {
        document.getElementById('adminInventoryTable').innerHTML = '<tr><td colspan="6"><div class="error-message">加载失败</div></td></tr>';
    }
}

function showCreateInventoryModal() {
    document.getElementById('adminModalTitle').textContent = '添加物资';
    document.getElementById('adminModalBody').innerHTML =
        '<div class="form-group"><label>物资名称</label><input type="text" id="invName" placeholder="请输入物资名称"></div>' +
        '<div class="form-group"><label>类别</label><select id="invCategory"><option>固定资产</option><option>消耗品</option><option>服装</option><option>奖品类</option><option>其他</option></select></div>' +
        '<div class="form-group"><label>数量</label><input type="number" id="invQuantity" value="1" min="0"></div>' +
        '<div class="form-group"><label>单位</label><input type="text" id="invUnit" placeholder="如：支、个、件"></div>' +
        '<div class="form-group"><label>描述</label><input type="text" id="invDesc" placeholder="请输入描述"></div>' +
        '<button class="submit-button" onclick="handleCreateInventory()">添加物资</button>';
    document.getElementById('adminModal').classList.add('show');
}

async function handleCreateInventory() {
    const name = document.getElementById('invName').value.trim();
    const category = document.getElementById('invCategory').value;
    const quantity = parseInt(document.getElementById('invQuantity').value);
    const unit = document.getElementById('invUnit').value.trim();
    const description = document.getElementById('invDesc').value.trim();

    if (!name) { alert('请填写物资名称'); return; }

    try {
        await createInventory({ name, category, quantity, unit, description });
        closeAdminModal();
        loadAdminInventory();
    } catch (err) {
        alert('添加失败：' + err.message);
    }
}

async function deleteInventoryHandler(id) {
    if (!confirm('确定要删除该物资吗？')) return;
    try {
        await deleteInventory(id);
        loadAdminInventory();
    } catch (err) {
        alert('删除失败：' + err.message);
    }
}

function editInventoryHandler(id) {
    const quantity = prompt('修改数量：');
    if (quantity === null) return;
    const name = prompt('修改名称：');
    if (name === null) return;

    updateInventory(id, { quantity: parseInt(quantity), name }).then(() => {
        alert('更新成功');
        loadAdminInventory();
    }).catch(err => alert('更新失败：' + err.message));
}

// ==================== 会员管理 ====================

async function loadAdminMembers() {
    try {
        const data = await getMembers();
        const members = data.members || [];
        const tbody = document.getElementById('adminMembersTable');

        if (members.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#999;">暂无会员</td></tr>';
        } else {
            const roleMap = { 'president': '社长', 'admin': '管理员', 'member': '成员' };
            tbody.innerHTML = members.map(m =>
                '<tr>' +
                '<td>' + escapeHtml(m.name) + '</td>' +
                '<td>' + escapeHtml(m.student_id) + '</td>' +
                '<td>' + escapeHtml(m.college || '-') + '</td>' +
                '<td>' + escapeHtml(m.email || '-') + '</td>' +
                '<td><span class="badge badge-info">' + (roleMap[m.role] || m.role) + '</span></td>' +
                '<td>' + (m.created_at ? m.created_at.slice(0, 10) : '') + '</td>' +
                '<td>' +
                '<button class="btn-small btn-edit" onclick="showEditMemberModal(' + m.id + ', \'' + escapeHtml(m.name) + '\', \'' + escapeHtml(m.email || '') + '\', \'' + escapeHtml(m.phone || '') + '\', \'' + escapeHtml(m.college || '') + '\', \'' + escapeHtml(m.role) + '\')">编辑</button>' +
                '<button class="btn-small btn-reject" onclick="deleteMemberHandler(' + m.id + ', \'' + escapeHtml(m.name) + '\')">删除</button>' +
                '</td>' +
                '</tr>'
            ).join('');
        }
    } catch (err) {
        document.getElementById('adminMembersTable').innerHTML = '<tr><td colspan="7"><div class="error-message">加载失败</div></td></tr>';
    }
}

function showEditMemberModal(id, name, email, phone, college, role) {
    document.getElementById('adminModalTitle').textContent = '编辑成员';
    document.getElementById('adminModalBody').innerHTML =
        '<div class="form-group"><label>姓名</label><input type="text" id="editMemberName" value="' + escapeHtml(name) + '"></div>' +
        '<div class="form-group"><label>邮箱</label><input type="email" id="editMemberEmail" value="' + escapeHtml(email) + '"></div>' +
        '<div class="form-group"><label>电话</label><input type="text" id="editMemberPhone" value="' + escapeHtml(phone) + '"></div>' +
        '<div class="form-group"><label>学院</label><input type="text" id="editMemberCollege" value="' + escapeHtml(college) + '"></div>' +
        '<div class="form-group"><label>角色</label><select id="editMemberRole"><option value="member"' + (role === 'member' ? ' selected' : '') + '>成员</option><option value="admin"' + (role === 'admin' ? ' selected' : '') + '>管理员</option><option value="president"' + (role === 'president' ? ' selected' : '') + '>社长</option></select></div>' +
        '<button class="submit-button" onclick="handleEditMember(' + id + ')">保存</button>';
    document.getElementById('adminModal').classList.add('show');
}

async function handleEditMember(id) {
    const name = document.getElementById('editMemberName').value.trim();
    const email = document.getElementById('editMemberEmail').value.trim();
    const phone = document.getElementById('editMemberPhone').value.trim();
    const college = document.getElementById('editMemberCollege').value.trim();
    const role = document.getElementById('editMemberRole').value;

    if (!name) { alert('请填写姓名'); return; }

    try {
        await updateMember(id, { name, email, phone, college, role });
        closeAdminModal();
        loadAdminMembers();
    } catch (err) {
        alert('编辑失败：' + err.message);
    }
}

async function deleteMemberHandler(id, name) {
    if (!confirm('确定要删除成员「' + name + '」吗？\n\n该操作会同时删除该成员的报名记录、签到记录等数据。')) return;
    try {
        await deleteMember(id);
        loadAdminMembers();
    } catch (err) {
        alert('删除失败：' + err.message);
    }
}

// ==================== 签到管理 ====================

async function loadAdminCheckinsTab() {
    // 填充活动下拉
    try {
        const data = await getEvents();
        const events = data.events || [];
        const select = document.getElementById('checkinEventSelect');
        select.innerHTML = '<option value="">-- 选择活动 --</option>' +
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
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#999;">请先选择活动</td></tr>';
        infoEl.innerHTML = '';
        lotteryEl.innerHTML = '<p style="color:#999;text-align:center;padding:20px;">请先选择活动并查看签到名单</p>';
        return;
    }

    try {
        const data = await getEventCheckins(eventId);
        infoEl.innerHTML = '活动：<strong>' + escapeHtml(data.event.title) + '</strong> | 状态：<strong>' + (data.event.status === 'ended' ? '已结束' : data.event.status === 'ongoing' ? '进行中' : '报名中') + '</strong> | 签到人数：<strong>' + data.checkinCount + '</strong>';

        if (data.checkins.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#999;">暂无签到记录</td></tr>';
        } else {
            tbody.innerHTML = data.checkins.map(c =>
                '<tr>' +
                '<td>' + escapeHtml(c.name) + '</td>' +
                '<td>' + escapeHtml(c.student_id) + '</td>' +
                '<td>' + escapeHtml(c.college || '-') + '</td>' +
                '<td>' + (c.checked_in_at ? new Date(c.checked_in_at).toLocaleString('zh-CN') : '') + '</td>' +
                '</tr>'
            ).join('');
        }

        // 抽奖区域
        if (data.lotteryWinner) {
            lotteryEl.innerHTML =
                '<div class="lottery-result">' +
                '<h4>🎉 红包已抽取</h4>' +
                '<div class="lottery-winner-card">' +
                '<div class="winner-avatar">🏆</div>' +
                '<div class="winner-name">' + escapeHtml(data.lotteryWinner.name) + '</div>' +
                '<div class="winner-id">' + escapeHtml(data.lotteryWinner.student_id) + '</div>' +
                '<div class="winner-time">抽取时间：' + new Date(data.lotteryWinner.drawn_at).toLocaleString('zh-CN') + '</div>' +
                '</div>' +
                '</div>';
        } else if (data.event.status === 'ended' && data.checkinCount > 0) {
            lotteryEl.innerHTML =
                '<div style="text-align:center;padding:20px;">' +
                '<p style="margin-bottom:15px;">签到人数：<strong>' + data.checkinCount + '</strong> 人</p>' +
                '<button class="btn-lottery" onclick="drawLotteryHandler(' + eventId + ')">🎁 抽取红包</button>' +
                '</div>';
        } else if (data.event.status !== 'ended') {
            lotteryEl.innerHTML = '<p style="color:#999;text-align:center;padding:20px;">活动结束后才能抽奖</p>';
        } else {
            lotteryEl.innerHTML = '<p style="color:#999;text-align:center;padding:20px;">无人签到，无法抽奖</p>';
        }
    } catch (err) {
        tbody.innerHTML = '<tr><td colspan="4"><div class="error-message">加载失败：' + escapeHtml(err.message) + '</div></td></tr>';
    }
}

async function drawLotteryHandler(eventId) {
    if (!confirm('确定要抽取红包吗？将从已签到的同学中随机选出一位中奖者。')) return;
    try {
        const result = await drawLottery(eventId);
        alert('🎉 中奖者：' + result.winner.name + '（' + result.winner.studentId + '）！请线下发放 5 元红包。');
        loadAdminCheckins();
    } catch (err) {
        alert('抽奖失败：' + err.message);
    }
}

async function loadAdminLeaderboard() {
    const tbody = document.getElementById('checkinLeaderboardTable');
    if (!tbody) return;

    try {
        const data = await getCheckinLeaderboard();
        const list = data.leaderboard || [];

        if (list.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#999;">暂无签到记录</td></tr>';
            return;
        }

        const medals = ['🥇', '🥈', '🥉'];
        tbody.innerHTML = list.map((item, i) =>
            '<tr>' +
            '<td>' + (medals[i] || (i + 1)) + '</td>' +
            '<td>' + escapeHtml(item.name) + '</td>' +
            '<td>' + escapeHtml(item.student_id) + '</td>' +
            '<td>' + escapeHtml(item.college || '-') + '</td>' +
            '<td><strong>' + item.checkin_count + '</strong> 次</td>' +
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
    resultEl.innerHTML = '<div style="padding:10px;background:#fff3e0;border-radius:6px;">⏳ 正在导入，请稍候...</div>';

    try {
        const data = await bulkUploadMembers(file);
        let html = '<div style="padding:12px;background:#e8f5e9;border-radius:6px;margin-bottom:10px;">';
        html += '<strong>' + data.message + '</strong>';
        html += '</div>';

        if (data.skipped.length > 0 || data.errors.length > 0) {
            html += '<div style="font-size:0.85rem;max-height:150px;overflow-y:auto;">';
            data.skipped.forEach(s => {
                html += '<div style="color:#e65100;">⚠ 第' + s.row + '行：' + escapeHtml(s.name) + '（' + escapeHtml(s.studentId) + '）— ' + escapeHtml(s.reason) + '</div>';
            });
            data.errors.forEach(e => {
                html += '<div style="color:#f44336;">❌ 第' + e.row + '行：' + escapeHtml(e.name) + ' — ' + escapeHtml(e.reason) + '</div>';
            });
            html += '</div>';
        }
        resultEl.innerHTML = html;

        loadAdminMembers();
    } catch (err) {
        resultEl.innerHTML = '<div class="error-message">导入失败：' + escapeHtml(err.message) + '</div>';
    }

    input.value = '';
}

function downloadMemberTemplate() {
    // 用 CSV 格式生成模板（Excel 可直接打开）
    const header = '姓名,学号,邮箱,电话,学院';
    const example = '张三,2024001,zhang@example.com,13900001111,计算机学院\n李四,2024002,li@example.com,13900002222,商学院';
    const csv = '﻿' + header + '\n' + example; // BOM for Excel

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
