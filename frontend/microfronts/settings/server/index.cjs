const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream');

const MIME_TYPES = {
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.map': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.eot': 'application/vnd.ms-fontobject',
};

function createStaticServer({ distDir = path.resolve(__dirname, '../dist') } = {}) {
    const root = path.resolve(distDir);

    return http.createServer(async (request, response) => {
        response.setHeader('Access-Control-Allow-Origin', '*');
        response.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
        response.setHeader('X-Content-Type-Options', 'nosniff');
        response.setHeader('Cache-Control', 'no-store');

        if (request.method === 'OPTIONS') {
            response.writeHead(204).end();
            return;
        }
        if (request.method !== 'GET' && request.method !== 'HEAD') {
            response.setHeader('Allow', 'GET, HEAD, OPTIONS');
            response.writeHead(405).end();
            return;
        }

        let filePath;
        try {
            const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
            filePath = path.resolve(root, `.${pathname}`);
            if (!filePath.startsWith(`${root}${path.sep}`)) {
                response.writeHead(404).end();
                return;
            }
        } catch {
            response.writeHead(400).end();
            return;
        }

        let stat;
        try {
            stat = await fs.promises.stat(filePath);
            if (!stat.isFile()) {
                response.writeHead(404).end();
                return;
            }
        } catch {
            response.writeHead(404).end();
            return;
        }

        const name = path.basename(filePath);
        if (/\.[a-f0-9]{8,}\.(?:js|css|map|png|jpe?g|gif|webp|ico|svg|woff2?|ttf|eot)$/i.test(name)) {
            response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
        response.setHeader('Content-Type', MIME_TYPES[path.extname(filePath)] || 'application/octet-stream');
        response.setHeader('Content-Length', stat.size);

        if (request.method === 'HEAD') {
            response.writeHead(200).end();
            return;
        }
        pipeline(fs.createReadStream(filePath), response, (error) => {
            if (error && !response.destroyed) response.destroy(error);
        });
    });
}

if (require.main === module) {
    const { loadEnv } = require('../config/loadEnv.cjs');
    loadEnv(path.resolve(__dirname, '..'));
    const host = process.env.HOST || '0.0.0.0';
    const port = Number(process.env.PORT) || 3003;
    createStaticServer().listen(port, host, () => {
        console.log(`[settings] http://${host}:${port}/remoteEntry.js`);
    });
}

module.exports = { createStaticServer };
