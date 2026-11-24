import { fileURLToPath } from 'node:url';
import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
    stories: [
        '../src/**/stories/index.ts',
        '../../core/stories/*.stories.ts',
        '../../microfonts/settings/stories/*.stories.ts',
    ],
    experimental_indexers: async (indexers = []) => {
        const csfIndexer = indexers.find(({ test }) => test.test('Component.stories.ts'));
        if (!csfIndexer) {
            throw new Error('Storybook CSF indexer is required to load stories/index.ts.');
        }
        return [...indexers, {
            ...csfIndexer,
            test: /[/\\]stories[/\\]index\.ts$/,
        }];
    },
    addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
    framework: {
        name: '@storybook/react-vite',
        options: {
            builder: {
                // The package's Vite config builds a library, not an HTML app.
                viteConfigPath: fileURLToPath(new URL('./vite.config.ts', import.meta.url)),
            },
        },
    },
    core: {
        disableTelemetry: true,
    },
};

export default config;
