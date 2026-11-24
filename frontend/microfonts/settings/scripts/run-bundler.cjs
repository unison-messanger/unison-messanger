const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createBundlerConfig } = require('../config/createBundlerConfig.cjs');
const { loadEnv, resolveBundler } = require('../config/loadEnv.cjs');

function readArg(name, fallback) {
    const index = process.argv.indexOf(`--${name}`);
    return index === -1 ? fallback : process.argv[index + 1] ?? fallback;
}

async function run() {
    const rootDir = path.resolve(__dirname, '..');
    loadEnv(rootDir);
    const isServe = process.argv.includes('--serve');

    if (!isServe && process.env.UNISON_UI_KIT_BUILT !== '1') {
        const command = process.env.npm_execpath ? process.execPath : 'npm';
        const args = [...(process.env.npm_execpath ? [process.env.npm_execpath] : []), 'run', 'build'];
        execFileSync(command, args, {
            cwd: path.resolve(rootDir, '../../ui-kit'),
            stdio: 'inherit',
        });
    }

    const bundler = resolveBundler();
    const config = createBundlerConfig({
        rootDir,
        bundler,
        mode: isServe ? 'development' : 'production',
        host: readArg('host', process.env.HOST || '0.0.0.0'),
        port: Number(readArg('port', process.env.PORT)) || 3003,
    });

    console.log(`[settings] ${bundler}, ${isServe ? 'development server' : 'production build'}`);
    const compiler = bundler === 'rspack'
        ? require('@rspack/core').rspack(config)
        : require('webpack')(config);

    if (isServe) {
        const DevServer = bundler === 'rspack'
            ? require('@rspack/dev-server').RspackDevServer
            : require('webpack-dev-server');
        await new DevServer(config.devServer, compiler).start();
        return;
    }

    await new Promise((resolve, reject) => {
        compiler.run((error, stats) => {
            compiler.close((closeError) => {
                if (error || closeError) return reject(error || closeError);
                if (!stats) return reject(new Error('Settings bundler produced no stats'));
                console.log(stats.toString({ colors: true, preset: 'normal' }));
                if (stats.hasErrors()) return reject(new Error('Settings build failed'));
                resolve();
            });
        });
    });
}

run().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
