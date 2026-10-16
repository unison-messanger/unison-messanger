const { createBundlerConfig } = require('./config/createBundlerConfig.cjs');
const { loadEnv, resolveBundler } = require('./config/loadEnv.cjs');

const rootDir = __dirname;
loadEnv(rootDir);

module.exports = createBundlerConfig({
    bundler: resolveBundler(),
    target: process.env.APP_TARGET === 'mobile' ? 'mobile' : 'desktop',
    mode: process.env.NODE_ENV === 'production' ? 'production' : 'development',
    rootDir,
});
