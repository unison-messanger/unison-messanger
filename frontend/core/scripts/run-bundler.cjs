const path = require('path');
const { execFileSync } = require('node:child_process');
const { createBundlerConfig } = require('../config/createBundlerConfig.cjs');
const { loadEnv, resolveBundler } = require('../config/loadEnv.cjs');

function readArg(name, fallback) {
    const index = process.argv.indexOf(`--${name}`);

    if (index === -1) {
        return fallback;
    }

    return process.argv[index + 1] ?? fallback;
}

function hasFlag(name) {
    return process.argv.includes(`--${name}`);
}

async function run() {
    const rootDir = path.resolve(__dirname, '..');
    const isServe = hasFlag('serve');
    if (!isServe && process.env.UNISON_UI_KIT_BUILT !== '1') {
        const command = process.env.npm_execpath ? process.execPath : 'npm';
        const args = [...(process.env.npm_execpath ? [process.env.npm_execpath] : []), 'run', 'build'];
        execFileSync(command, args, {
            cwd: path.resolve(rootDir, '../ui-kit'),
            stdio: 'inherit',
        });
    }
    loadEnv(rootDir);

    const bundler = resolveBundler();
    const target = readArg('target', 'desktop');
    const host = readArg('host', process.env.HOST || '0.0.0.0');
    const port = Number(readArg('port', process.env.PORT) || 0) || undefined;
    const mode = isServe ? 'development' : 'production';

    console.log(`[bundler] ${bundler} (USE_RSPACK=${process.env.USE_RSPACK ?? 'unset'})`);

    const config = createBundlerConfig({
        bundler,
        target,
        mode,
        rootDir,
        host,
        port,
    });

    if (bundler === 'rspack') {
        const { rspack } = require('@rspack/core');
        const compiler = rspack(config);

        if (isServe) {
            const { RspackDevServer } = require('@rspack/dev-server');
            const server = new RspackDevServer(config.devServer, compiler);
            await server.start();
            return;
        }

        await runCompiler(compiler);
        return;
    }

    const webpack = require('webpack');
    const compiler = webpack(config);

    if (isServe) {
        const WebpackDevServer = require('webpack-dev-server');
        const server = new WebpackDevServer(config.devServer, compiler);
        await server.start();
        return;
    }

    await runCompiler(compiler);
}

function runCompiler(compiler) {
    return new Promise((resolve, reject) => {
        compiler.run((error, stats) => {
            compiler.close((closeError) => {
                if (error) {
                    reject(error);
                    return;
                }

                if (closeError) {
                    reject(closeError);
                    return;
                }

                if (!stats) {
                    reject(new Error('Bundler produced no stats'));
                    return;
                }

                console.log(
                    stats.toString({
                        colors: true,
                        preset: 'normal',
                    }),
                );

                if (stats.hasErrors()) {
                    reject(new Error('Build failed'));
                    return;
                }

                resolve();
            });
        });
    });
}

run().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
