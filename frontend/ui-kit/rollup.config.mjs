import { dts } from 'rollup-plugin-dts';

function declarations(name, input) {
    return {
        input,
        output: [
            { file: `dist/${name}.d.ts`, format: 'es' },
            { file: `dist/${name}.d.cts`, format: 'es' },
        ],
        // Styles are loaded explicitly by consumers and have no declaration side effects.
        external: (id) => id.endsWith('.css'),
        treeshake: { moduleSideEffects: false },
        plugins: [
            dts({ tsconfig: './tsconfig.build.json' }),
            ...(name === 'index'
                ? [{
                    name: 'stylesheet-declaration',
                    generateBundle() {
                        for (const extension of ['ts', 'cts']) {
                            this.emitFile({
                                type: 'asset',
                                fileName: `styles.d.${extension}`,
                                source: 'export {};\n',
                            });
                        }
                    },
                }]
                : []),
        ],
    };
}

export default [
    declarations('index', 'src/index.ts'),
    declarations('phone', 'src/common/lib/phone/index.ts'),
];
