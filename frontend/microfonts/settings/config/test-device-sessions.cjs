const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const compiled = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, '../src/deviceSessions.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const modulePromise = import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
const sessions = [
    { id: 'current', current: true }, { id: 'phone', current: false }, { id: 'desktop', current: false },
];

test('bulk termination re-reads devices and preserves the current session', async () => {
    const { terminateDeviceSessions } = await modulePromise;
    const calls = [];
    const result = await terminateDeviceSessions({ readSessions: async () => sessions, revokeSession: async id => { calls.push(id); } }, { type: 'others' });
    assert.deepEqual(calls, ['phone', 'desktop']);
    assert.deepEqual(result.sessions, [sessions[0]]);
    assert.equal(result.failed, false);
});

test('partial failure retains the failed session for retry', async () => {
    const { terminateDeviceSessions } = await modulePromise;
    const result = await terminateDeviceSessions({ readSessions: async () => sessions, revokeSession: async id => { if (id === 'phone') throw new Error('Offline'); } }, { type: 'others' });
    assert.equal(result.failed, true);
    assert.deepEqual(result.sessions, sessions.slice(0, 2));
});

test('a stale selection cannot terminate the current device', async () => {
    const { terminateDeviceSessions } = await modulePromise;
    let calls = 0;
    await assert.rejects(() => terminateDeviceSessions({ readSessions: async () => sessions, revokeSession: async () => { calls++; } }, { type: 'session', id: 'current' }));
    assert.equal(calls, 0);
});

test('bulk termination requires an identified current device', async () => {
    const { terminateDeviceSessions } = await modulePromise;
    let calls = 0;
    await assert.rejects(() => terminateDeviceSessions({ readSessions: async () => sessions.slice(1), revokeSession: async () => { calls++; } }, { type: 'others' }));
    assert.equal(calls, 0);
});

test('single-device termination leaves every other device active', async () => {
    const { terminateDeviceSessions } = await modulePromise;
    const calls = [];
    const result = await terminateDeviceSessions({ readSessions: async () => sessions, revokeSession: async id => { calls.push(id); } }, { type: 'session', id: 'phone' });
    assert.deepEqual(calls, ['phone']);
    assert.deepEqual(result.sessions, [sessions[0], sessions[2]]);
});

test('device labels distinguish Edge from Chrome and recognize iPad browsers', async () => {
    const { describeDevice, deviceActivity } = await modulePromise;
    assert.equal(describeDevice('Windows NT 10.0 Chrome/159.0 Safari/537.36 Edg/159.0').browser, 'Microsoft Edge 159');
    assert.equal(describeDevice('Macintosh Version/18.0 Mobile/15E148 Safari/604.1').device, 'iPad');
    assert.equal(deviceActivity('invalid', 'en', 'Unknown'), 'Unknown');
});
