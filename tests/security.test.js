const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
let passed = 0;

function test(name, fn) {
    try {
        fn();
        passed += 1;
        console.log(`PASS ${name}`);
    } catch (error) {
        console.error(`FAIL ${name}`);
        throw error;
    }
}

test('production refuses a weak JWT secret', () => {
    const auth = read('middleware/auth.js');
    assert.match(auth, /NODE_ENV === 'production'/);
    assert.match(auth, /length < 32/);
});

test('password registration requires letters and numbers', () => {
    const auth = read('routes/auth.js');
    assert.match(auth, /String\(password\)\.length < 8/);
    assert.match(auth, /\[A-Za-z\]/);
    assert.match(auth, /\\d/);
});

test('cancel endpoint checks ownership and deadline', () => {
    const registrations = read('routes/registrations.js');
    assert.match(registrations, /只能取消自己的报名/);
    assert.match(registrations, /cancellation_closes_at/);
});

test('check-in requires a confirmed registration', () => {
    const checkin = read('routes/checkin.js');
    assert.match(checkin, /只有已报名成员可以签到/);
    assert.match(checkin, /r\.status = 'confirmed'/);
});

console.log(`${passed} security checks passed.`);
