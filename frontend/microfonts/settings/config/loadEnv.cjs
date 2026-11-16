const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');

function loadEnv(rootDir) {
    for (const [file, override] of [['.env', false], ['.env.local', true]]) {
        const envPath = path.join(rootDir, file);
        if (fs.existsSync(envPath)) {
            dotenv.config({ path: envPath, override, quiet: true });
        }
    }
}

function resolveBundler() {
    const value = process.env.USE_RSPACK?.trim().toLowerCase();
    if (!value || ['true', '1', 'yes', 'on'].includes(value)) return 'rspack';
    if (['false', '0', 'no', 'off'].includes(value)) return 'webpack';
    throw new Error(`Invalid USE_RSPACK="${process.env.USE_RSPACK}". Use true or false.`);
}

module.exports = { loadEnv, resolveBundler };
