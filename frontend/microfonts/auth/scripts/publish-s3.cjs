const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const rootDir = path.resolve(__dirname, '..');
const mediaDir = path.resolve(rootDir, '../../../backend/media-service');
const cliArgs = process.argv.slice(2);

function execute(command, args, cwd) {
    const result = spawnSync(command, args, { cwd, stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status || 1);
}

try {
    let go = 'go';
    const lookup = spawnSync(go, ['version'], { stdio: 'ignore' });
    if (lookup.error?.code === 'ENOENT') {
        const fallback = '/usr/local/go/bin/go';
        fs.accessSync(fallback, fs.constants.X_OK);
        go = fallback;
    } else if (lookup.error || lookup.status !== 0) {
        throw new Error('Go is unavailable; install Go 1.24 or newer to publish auth.');
    }

    const npm = process.env.npm_execpath ? process.execPath : 'npm';
    const npmArgs = [...(process.env.npm_execpath ? [process.env.npm_execpath] : []), 'run', 'build'];
    execute(npm, npmArgs, rootDir);
    execute(go, ['run', './cmd/publish-auth', '--dist', path.join(rootDir, 'dist'), ...cliArgs], mediaDir);
} catch (error) {
    console.error(`Auth publication failed: ${error.message}`);
    process.exitCode = 1;
}
