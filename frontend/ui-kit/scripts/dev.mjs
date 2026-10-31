import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import console from 'node:console';

const require = createRequire(import.meta.url);
const rootDir = path.resolve(import.meta.dirname, '..');
const npmCli = process.env.npm_execpath;

if (!npmCli) {
    throw new Error('Start the library watcher with npm run dev.');
}

// Produce a complete package before watching; JS/CSS rebuilds must retain its types.
execFileSync(process.execPath, [npmCli, 'run', 'build'], { cwd: rootDir, stdio: 'inherit' });

const watchers = [
    spawn(process.execPath, [
        path.join(path.dirname(require.resolve('vite/package.json')), 'bin/vite.js'),
        'build', '--watch', '--emptyOutDir', 'false',
    ], { cwd: rootDir, stdio: 'inherit' }),
    spawn(process.execPath, [
        path.join(path.dirname(require.resolve('rollup/package.json')), 'dist/bin/rollup'),
        '--config', 'rollup.config.mjs', '--watch',
    ], { cwd: rootDir, stdio: 'inherit' }),
];

let stopping = false;
function stop(signal = 'SIGTERM') {
    if (stopping) return;
    stopping = true;
    for (const watcher of watchers) watcher.kill(signal);
}

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stop(signal));
for (const watcher of watchers) {
    watcher.on('error', (error) => {
        console.error(error);
        process.exitCode = 1;
        stop();
    });
    watcher.on('exit', (code) => {
        if (!stopping) {
            process.exitCode = code ?? 1;
            stop();
        }
    });
}
