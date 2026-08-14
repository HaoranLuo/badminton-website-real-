// API 封装模块 - 所有前端与后端的通信都通过这里

const API_BASE = '/api';

// ==================== Token 管理 ====================

function getToken() {
    return null;
}

function setToken(token) {
    // 会话由安全的 HttpOnly Cookie 管理
}

function clearToken() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
}

function getUser() {
    const u = localStorage.getItem('user');
    return u ? JSON.parse(u) : null;
}

async function restoreSession() {
    try {
        const data = await apiGet('/auth/me');
        setUser(data.user);
        return data.user;
    } catch (_) {
        clearToken();
        return null;
    }
}

function setUser(user) {
    localStorage.setItem('user', JSON.stringify(user));
}

function isLoggedIn() {
    return !!getUser();
}

function isAdmin() {
    const user = getUser();
    return user && (user.role === 'admin' || user.role === 'president');
}

// ==================== HTTP 请求封装 ====================

async function request(method, path, body) {
    const headers = { 'Content-Type': 'application/json' };
    const token = getToken();
    if (token) {
        headers['Authorization'] = 'Bearer ' + token;
    }

    const opts = { method, headers, credentials: 'same-origin' };
    if (body) {
        opts.body = JSON.stringify(body);
    }

    const res = await fetch(API_BASE + path, opts);
    const data = await res.json();

    if (!res.ok) {
        const err = new Error(data.error || '请求失败');
        err.status = res.status;
        throw err;
    }

    return data;
}

function apiGet(path)    { return request('GET', path); }
function apiPost(path, body) { return request('POST', path, body); }
function apiPut(path, body)  { return request('PUT', path, body); }
function apiDelete(path)     { return request('DELETE', path); }

// ==================== Auth API ====================

async function loginApi(account, password) {
    const data = await apiPost('/auth/login', { account, password });
    setUser(data.user);
    return data.user;
}

async function registerApi(userInfo) {
    const data = await apiPost('/auth/register', userInfo);
    setToken(data.token);
    setUser(data.user);
    return data.user;
}

async function logout() {
    try { await apiPost('/auth/logout', {}); } catch (_) { }
    clearToken();
}

// ==================== Events API ====================

function getEvents() {
    return apiGet('/events');
}

function createEvent(eventData) {
    return apiPost('/events', eventData);
}

function updateEvent(id, eventData) {
    return apiPut('/events/' + id, eventData);
}

function endEvent(id) {
    return apiPut('/events/' + id + '/end');
}

function createEventGroup(eventId, groupData) {
    return apiPost('/events/' + eventId + '/groups', groupData);
}

function deleteEvent(id) {
    return apiDelete('/events/' + id);
}

// ==================== Registrations API ====================

function registerForEvent(groupId) {
    return apiPost('/registrations', { groupId });
}

function cancelRegistration(id) {
    return apiDelete('/registrations/' + id);
}

function getMyRegistrations() {
    return apiGet('/registrations/mine');
}

function changePassword(currentPassword, newPassword) {
    return apiPost('/auth/change-password', { currentPassword, newPassword });
}

// ==================== Applications API ====================

function submitApplication(appData) {
    return apiPost('/applications', appData);
}

function getApplications() {
    return apiGet('/applications');
}

function updateApplication(id, status) {
    return apiPut('/applications/' + id, { status });
}

// ==================== Finance API ====================

function getPublicFinance() {
    return apiGet('/finance');
}

function getAllFinance() {
    return apiGet('/finance/all');
}

function createFinance(record) {
    return apiPost('/finance', record);
}

function updateFinance(id, record) {
    return apiPut('/finance/' + id, record);
}

function deleteFinance(id) {
    return apiDelete('/finance/' + id);
}

// ==================== Inventory API ====================

function getInventory() {
    return apiGet('/inventory');
}

function createInventory(item) {
    return apiPost('/inventory', item);
}

function updateInventory(id, item) {
    return apiPut('/inventory/' + id, item);
}

function deleteInventory(id) {
    return apiDelete('/inventory/' + id);
}

// ==================== Members API ====================

function getMembers() {
    return apiGet('/members');
}

// ==================== Stats API ====================

function getStats() {
    return apiGet('/stats');
}

// ==================== Checkin API ====================

function checkIn(eventId) {
    return apiPost('/checkin/' + eventId);
}

function getMyCheckins() {
    return apiGet('/checkin/mine');
}

function getCheckinStatus(eventId) {
    return apiGet('/checkin/' + eventId + '/status');
}

function getEventCheckins(eventId) {
    return apiGet('/checkin/event/' + eventId);
}

function drawLottery(eventId) {
    return apiPost('/checkin/event/' + eventId + '/lottery');
}

function getLotteryResult(eventId) {
    return apiGet('/checkin/event/' + eventId + '/lottery-result');
}

function getCheckinLeaderboard() {
    return apiGet('/checkin/leaderboard');
}

function uploadImage(file) {
    const formData = new FormData();
    formData.append('file', file);
    const headers = {};
    const token = getToken();
    if (token) {
        headers['Authorization'] = 'Bearer ' + token;
    }
    return fetch('/api/checkin/upload', { method: 'POST', headers, body: formData })
        .then(res => {
            if (!res.ok) {
                return res.json().then(data => { throw new Error(data.error || '上传失败'); });
            }
            return res.json();
        })
        .then(data => {
            if (!data.url) throw new Error(data.error || '上传失败');
            return data;
        });
}

// ==================== Members API (扩展) ====================

function updateMember(id, data) {
    return apiPut('/members/' + id, data);
}

function deleteMember(id) {
    return apiDelete('/members/' + id);
}

async function bulkUploadMembers(file) {
    const formData = new FormData();
    formData.append('file', file);
    const headers = {};
    const token = getToken();
    if (token) {
        headers['Authorization'] = 'Bearer ' + token;
    }
    const res = await fetch('/api/members/bulk-upload', { method: 'POST', headers, body: formData });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '上传失败');
    return data;
}
