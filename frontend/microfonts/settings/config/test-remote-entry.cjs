const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createBundlerConfig } = require('./createBundlerConfig.cjs');

for (const bundler of ['rspack', 'webpack']) {
    test(`${bundler} remote entry includes injected dev-server startup without extra initial scripts`, async (t) => {
        const outputPath = await fs.mkdtemp(path.join(os.tmpdir(), `unison-settings-${bundler}-`));
        t.after(() => fs.rm(outputPath, { recursive: true, force: true }));
        const config = createBundlerConfig({
            bundler,
            mode: 'development',
            rootDir: path.resolve(__dirname, '..'),
        });
        config.output.path = outputPath;
        const api = bundler === 'rspack' ? require('@rspack/core').rspack : require('webpack');
        const compiler = api(config);

        // Dev servers inject these unnamed entries into the federation container.
        // A host loads no HTML from this remote, so no other initial scripts may
        // be required before remoteEntry.js exposes get/init.
        for (const entry of bundler === 'rspack'
            ? ['@rspack/dev-server/client/index.js', '@rspack/core/hot/dev-server.js']
            : ['webpack-dev-server/client/index.js', 'webpack/hot/dev-server.js']) {
            new api.EntryPlugin(config.context, require.resolve(entry), { name: undefined }).apply(compiler);
        }
        new api.HotModuleReplacementPlugin().apply(compiler);

        const stats = await new Promise((resolve, reject) => {
            compiler.run((error, result) => {
                compiler.close((closeError) => {
                    if (error || closeError) return reject(error || closeError);
                    resolve(result);
                });
            });
        });
        assert.equal(stats.hasErrors(), false, stats.toString({ all: false, errors: true }));

        const uiKitSrc = path.resolve(config.context, '../../ui-kit/src');
        const dependencies = new Set(stats.compilation.fileDependencies);
        for (const file of ['index.ts', 'common/styles/index.css']) {
            assert.ok(dependencies.has(path.join(uiKitSrc, file)), `UI kit source ${file} must be watched`);
        }

        const details = stats.toJson({ all: false, entrypoints: true });
        assert.deepEqual(details.entrypoints.unison_settings.assets.map((asset) => asset.name), ['remoteEntry.js']);
    });
}
