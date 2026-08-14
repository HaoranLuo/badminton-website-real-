const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const files = [
    'server.js', 'db/init.js', 'middleware/auth.js',
    ...fs.readdirSync(path.join(root, 'routes')).filter(f => f.endsWith('.js')).map(f => `routes/${f}`),
    ...fs.readdirSync(path.join(root, 'public')).filter(f => f.endsWith('.js')).map(f => `public/${f}`)
];

for (const file of files) {
    const result = spawnSync(process.execPath, ['--check', path.join(root, file)], { stdio: 'inherit' });
    if (result.status !== 0) process.exit(result.status || 1);
}
console.log(`Checked ${files.length} JavaScript files.`);
