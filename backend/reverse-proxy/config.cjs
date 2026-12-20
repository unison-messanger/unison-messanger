const fs = require('node:fs');
const path = require('node:path');

function port(value, name) {
    if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 65535) {
        throw new Error(`${name} must be a port between 1 and 65535.`);
    }
    return value;
}

function upstream(value, name) {
    const match = /^(?:[a-z0-9.-]+|\[[a-f0-9:]+\]):(\d+)$/i.exec(value);
    if (!match) throw new Error(`${name} must be a host:port address.`);
    port(match[1], name);
    return value;
}

function renderConfig(env = process.env) {
    const values = {
        // Linux cannot reopen a Node child-process socket via /dev/stdout.
        ACCESS_LOG: process.stdout.isTTY ? '/dev/stdout' : 'off',
        API_PROXY_PORT: port(env.API_PROXY_PORT || '8000', 'API_PROXY_PORT'),
        GATEWAY_UPSTREAM: upstream(env.GATEWAY_UPSTREAM || '127.0.0.1:4000', 'GATEWAY_UPSTREAM'),
        CHAT_UPSTREAM: upstream(env.CHAT_UPSTREAM || '127.0.0.1:8080', 'CHAT_UPSTREAM'),
    };
    return fs.readFileSync(path.join(__dirname, 'nginx.conf.template'), 'utf8')
        .replace(/\{\{(\w+)\}\}/g, (_match, name) => values[name]);
}

module.exports = { renderConfig };
