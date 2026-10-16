const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

function loadEnv(rootDir) {
    const base = path.join(rootDir, '.env');
    const local = path.join(rootDir, '.env.local');

    if (fs.existsSync(base)) {
        dotenv.config({ path: base, quiet: true });
    }

    if (fs.existsSync(local)) {
        dotenv.config({ path: local, override: true, quiet: true });
    }

    return process.env;
}

function getPublicEnv() {
    return {
        PUBLIC_API_URL: process.env.PUBLIC_API_URL || process.env.NEXT_PUBLIC_API_URL || '',
        PUBLIC_CHAT_API_URL:
            process.env.PUBLIC_CHAT_API_URL || process.env.NEXT_PUBLIC_CHAT_API_URL || '',
        PUBLIC_MEDIA_URL:
            process.env.PUBLIC_MEDIA_URL ||
            process.env.NEXT_PUBLIC_MEDIA_URL ||
            'http://localhost:8081',
    };
}

function resolveBundler() {
    const raw = process.env.USE_RSPACK;
    const value = raw?.trim().toLowerCase();

    if (value === undefined || value === '') {
        return 'rspack';
    }

    if (value === 'true' || value === '1' || value === 'yes' || value === 'on') {
        return 'rspack';
    }

    if (value === 'false' || value === '0' || value === 'no' || value === 'off') {
        return 'webpack';
    }

    throw new Error(
        `Invalid USE_RSPACK="${raw}". Use true (Rspack) or false (Webpack) in .env.local.`,
    );
}

module.exports = { loadEnv, getPublicEnv, resolveBundler };
