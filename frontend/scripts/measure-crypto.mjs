// Optional local benchmark. See docs/crypto-performance.md for the isolated Playwright setup.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import ts from 'typescript';

const warmups = 2;
const repetitions = 9;
const scenarios = ['messages', 'file1', 'file16'];
const mib = 1024 ** 2;

// Use CommonJS resolution so an external Playwright install can be supplied via NODE_PATH.
const require = createRequire(import.meta.url);
let chromium;
try {
    ({ chromium } = require('playwright'));
} catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error;
    throw new Error('Playwright is required for this benchmark. See docs/crypto-performance.md.');
}

async function createPage(context) {
    const source = new URL('../core/src/entities/message/lib/encryptionProtocol.ts', import.meta.url);
    const { outputText } = ts.transpileModule(await readFile(source, 'utf8'), {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
    });
    const origin = 'http://localhost/';
    // Both responses are fulfilled in memory. There is no HTTP listener.
    await context.route('**/*', route => {
        const url = route.request().url();
        if (url === origin) {
            return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>STREAM</title>' });
        }
        if (url === origin + 'protocol.mjs') {
            return route.fulfill({ contentType: 'text/javascript', body: outputText });
        }
        return route.abort();
    });
    const page = await context.newPage();
    await page.goto(origin);
    await page.evaluate(prepareBenchmark);
    return page;
}

// Runs entirely inside the isolated page. Keys and plaintext stay in that context.
async function prepareBenchmark() {
    if (!isSecureContext || !crypto.subtle) throw new Error('Web Crypto is unavailable');
    const protocol = await import('./protocol.mjs');
    const alice = await protocol.createDeviceKey();
    const bob = await protocol.createDeviceKey();
    const devices = [alice, bob].map(({ keyId, publicKey }) => ({ keyId, publicKey }));
    const messages = Array.from({ length: 100 }, (_, index) => ({
        content: ('Synthetic STREAM message ' + index).padEnd(128, '.'),
        attachments: [],
    }));
    const room = 'synthetic-room';
    const sender = 'synthetic-alice';
    const digest = async blob => protocol.encodeBase64Url(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
    let file, expectedHash, encrypted, decrypted;

    window.prepare = async scenario => {
        file = expectedHash = encrypted = decrypted = undefined;
        if (scenario === 'messages') return;
        const bytes = new Uint8Array((scenario === 'file1' ? 1 : 16) * 1024 ** 2);
        // getRandomValues accepts at most 64 KiB in one call.
        for (let offset = 0; offset < bytes.length; offset += 65536) {
            crypto.getRandomValues(bytes.subarray(offset, offset + 65536));
        }
        file = new Blob([bytes], { type: 'application/octet-stream' });
        expectedHash = await digest(file);
    };

    window.encrypt = async () => {
        const start = performance.now();
        if (file) {
            encrypted = await protocol.encryptFile(room, file);
        } else {
            encrypted = [];
            for (const message of messages) {
                encrypted.push(await protocol.encryptEnvelope(room, sender, alice, devices, message));
            }
        }
        return performance.now() - start;
    };

    window.decrypt = async () => {
        const start = performance.now();
        if (file) {
            decrypted = await protocol.decryptFile(room, encrypted.blob, encrypted.encryption, file.type);
        } else {
            decrypted = [];
            for (const value of encrypted) {
                decrypted.push(await protocol.decryptEnvelope(room, sender, bob, protocol.readEnvelope(value)));
            }
        }
        return performance.now() - start;
    };

    window.verify = async () => {
        if (file) {
            if (encrypted.blob.size !== file.size + 16 || decrypted.size !== file.size || await digest(decrypted) !== expectedHash) {
                throw new Error('File round trip failed');
            }
        } else if (JSON.stringify(messages) !== JSON.stringify(decrypted)) {
            throw new Error('Message round trip failed');
        }
    };
}

async function snapshot(cdp) {
    const { metrics } = await cdp.send('Performance.getMetrics');
    const { ProcessTime, JSHeapUsedSize } = Object.fromEntries(metrics.map(({ name, value }) => [name, value]));
    const { backingStorageSize } = await cdp.send('Runtime.getHeapUsage');
    return { cpuSeconds: ProcessTime, heapMiB: JSHeapUsedSize / mib, backingMiB: backingStorageSize / mib };
}

async function measure(page, cdp, scenario) {
    await page.evaluate(name => window.prepare(name), scenario);
    await cdp.send('HeapProfiler.collectGarbage');
    const start = await snapshot(cdp);
    const encryptMs = await page.evaluate(() => window.encrypt());
    const encrypted = await snapshot(cdp);
    const decryptMs = await page.evaluate(() => window.decrypt());
    const end = await snapshot(cdp);
    await page.evaluate(() => window.verify());

    return {
        encryptMs, decryptMs, totalMs: encryptMs + decryptMs,
        rendererCpuMs: (end.cpuSeconds - start.cpuSeconds) * 1000,
        heapStartMiB: start.heapMiB, heapEncryptedMiB: encrypted.heapMiB, heapEndMiB: end.heapMiB,
        backingEndMiB: end.backingMiB,
    };
}

function median(values) {
    if (!values.every(Number.isFinite)) return 'n/a';
    const sorted = values.sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    const value = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
    return Number(value.toFixed(3));
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
    const context = await browser.newContext({ offline: true, serviceWorkers: 'block' });
    const page = await createPage(context);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable', { timeDomain: 'timeTicks' });
    const runs = new Map(scenarios.map(name => [name, []]));
    for (let round = 0; round < warmups + repetitions; round++) {
        // Rotate the order so no workload is always first.
        for (let index = 0; index < scenarios.length; index++) {
            const name = scenarios[(index + round) % scenarios.length];
            const result = await measure(page, cdp, name);
            if (round >= warmups) runs.get(name).push(result);
        }
    }
    const summary = {};
    for (const [name, rows] of runs) {
        summary[name] = Object.fromEntries(Object.keys(rows[0]).map(key => [key, median(rows.map(row => row[key]))]));
    }
    console.log('Verified all round trips. Medians of %d runs after %d warmups per scenario.', repetitions, warmups);
    console.table(summary);
} finally {
    await browser.close();
}
