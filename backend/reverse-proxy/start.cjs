const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { renderConfig } = require('./config.cjs');

function main() {
    const check = process.argv.includes('--test');
    const config = renderConfig();
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'unison-proxy-'));
    const cleanup = () => fs.rmSync(directory, { recursive: true, force: true });
    process.on('exit', cleanup);
    fs.mkdirSync(path.join(directory, 'client_body'));
    fs.mkdirSync(path.join(directory, 'proxy'));
    const configPath = path.join(directory, 'nginx.conf');
    fs.writeFileSync(configPath, config);

    const child = spawn(process.env.NGINX_BIN || 'nginx', [
        '-p', `${directory}/`, '-c', configPath, '-e', 'stderr',
        ...(check ? ['-t'] : ['-g', 'daemon off;']),
    ], { stdio: 'inherit' });

    for (const signal of ['SIGINT', 'SIGTERM']) {
        process.on(signal, () => child.kill('SIGTERM'));
    }
    child.on('error', (error) => {
        console.error(`Cannot start Nginx: ${error.message}. Install nginx or set NGINX_BIN.`);
        process.exitCode = 1;
    });
    child.on('exit', (code, signal) => {
        process.exitCode = code ?? (signal === 'SIGTERM' ? 0 : 1);
    });
}

try {
    main();
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
