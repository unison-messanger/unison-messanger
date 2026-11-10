const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createBundlerConfig } = require('./createBundlerConfig.cjs');

for (const bundler of ['rspack', 'webpack']) {
    test(`${bundler} compiles UI kit source imports without a dist directory`, async (t) => {
        const workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'unison-ui-kit-dev-')));
        t.after(() => fs.rmSync(workspace, { recursive: true, force: true }));
        const rootDir = path.join(workspace, 'core');
        const uiKitDir = path.join(workspace, 'ui-kit');
        const files = {
            'core/src/entries/mobile.ts': `
                import { MessageBubble } from '@unison-messanger/ui-kit';
                import { parsePhoneInput } from '@unison-messanger/ui-kit/phone';
                import '../globals.css';
                globalThis.bubble = MessageBubble();
                globalThis.phone = parsePhoneInput('123');
            `,
            'core/src/globals.css': "@import '@unison-messanger/ui-kit/styles.css';",
            'ui-kit/package.json': JSON.stringify({
                name: '@unison-messanger/ui-kit',
                exports: {
                    '.': './dist/index.js',
                    './phone': './dist/phone.js',
                    './styles.css': './dist/styles.css',
                },
            }),
            'ui-kit/src/index.ts': "export { MessageBubble } from './common/MessageBubble';",
            'ui-kit/src/common/MessageBubble.ts': `
                import styles from './MessageBubble.module.css';
                export const MessageBubble = (): string => styles.bubble;
            `,
            'ui-kit/src/common/MessageBubble.module.css': '.bubble { padding: 10px; }',
            'ui-kit/src/common/lib/phone/index.ts': 'export const parsePhoneInput = (value: string): string => value;',
            'ui-kit/src/common/styles/index.css': ':root { --bubble-mine: green; }',
        };
        for (const [relativePath, content] of Object.entries(files)) {
            const file = path.join(workspace, relativePath);
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, content);
        }
        const scopeDir = path.join(rootDir, 'node_modules/@unison-messanger');
        fs.mkdirSync(scopeDir, { recursive: true });
        fs.symlinkSync(uiKitDir, path.join(scopeDir, 'ui-kit'), 'dir');

        const config = createBundlerConfig({ bundler, target: 'mobile', mode: 'development', rootDir });
        config.entry = path.join(rootDir, 'src/entries/mobile.ts');
        config.plugins = [];
        const createCompiler = bundler === 'rspack' ? require('@rspack/core').rspack : require('webpack');
        const compiler = createCompiler(config);
        t.after(() => new Promise((resolve, reject) => {
            compiler.close((error) => error ? reject(error) : resolve());
        }));
        const stats = await new Promise((resolve, reject) => {
            compiler.run((error, result) => error ? reject(error) : resolve(result));
        });
        assert.equal(stats.hasErrors(), false, stats.toString({ all: false, errors: true }));
        assert.equal(fs.existsSync(path.join(uiKitDir, 'dist')), false);
        const dependencies = new Set(stats.compilation.fileDependencies);
        for (const relativePath of Object.keys(files).filter(file => file.startsWith('ui-kit/src/'))) {
            assert.equal(dependencies.has(path.join(workspace, relativePath)), true, `${relativePath} must be watched`);
        }
    });
}
