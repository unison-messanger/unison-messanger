const { execFileSync } = require('node:child_process');
const path = require('node:path');

for (const [index, target] of ['desktop', 'mobile'].entries()) {
    execFileSync(process.execPath, [path.join(__dirname, 'run-bundler.cjs'), '--target', target], {
        stdio: 'inherit',
        env: index === 0 ? process.env : { ...process.env, UNISON_UI_KIT_BUILT: '1' },
    });
}
