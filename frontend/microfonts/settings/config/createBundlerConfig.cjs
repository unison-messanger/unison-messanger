const path = require('node:path');

const shared = {
    react: { singleton: true, strictVersion: true, requiredVersion: '^19.2.4' },
    'react/jsx-runtime': {
        singleton: true,
        strictVersion: true,
        packageName: 'react',
        requiredVersion: '^19.2.4',
    },
    'react/jsx-dev-runtime': {
        singleton: true,
        strictVersion: true,
        packageName: 'react',
        requiredVersion: '^19.2.4',
    },
    'react-dom': { singleton: true, strictVersion: true, requiredVersion: '^19.2.4' },
    'react-dom/client': {
        singleton: true,
        strictVersion: true,
        packageName: 'react-dom',
        requiredVersion: '^19.2.4',
    },
    'react-router': { singleton: true, strictVersion: true, requiredVersion: '^7.8.0' },
};

function createBundlerConfig({
    bundler,
    mode,
    rootDir,
    host = process.env.HOST || '0.0.0.0',
    port = Number(process.env.PORT) || 3003,
}) {
    const isDev = mode !== 'production';
    const isRspack = bundler === 'rspack';
    const uiKitSrc = path.resolve(rootDir, '../../ui-kit/src');
    const { FederationPlugin, CssExtractPlugin } = loadPlugins(bundler);

    return {
        name: `${bundler}-settings`,
        context: rootDir,
        mode: isDev ? 'development' : 'production',
        entry: {},
        target: ['web', 'es2020'],
        devtool: isDev ? 'cheap-module-source-map' : 'source-map',
        output: {
            path: path.join(rootDir, 'dist'),
            publicPath: 'auto',
            uniqueName: 'unison-settings',
            scriptType: 'text/javascript',
            filename: 'assets/[name].[contenthash:8].js',
            chunkFilename: 'assets/[name].[contenthash:8].js',
            assetModuleFilename: 'assets/[name].[contenthash:8][ext]',
            clean: true,
        },
        resolve: {
            extensions: ['.tsx', '.ts', '.js', '.json'],
            ...(isDev ? {
                alias: {
                    '@unison-messanger/ui-kit$': path.join(uiKitSrc, 'index.ts'),
                    '@unison-messanger/ui-kit/styles.css$': path.join(uiKitSrc, 'common/styles/index.css'),
                },
            } : {}),
        },
        module: {
            rules: [
                {
                    test: /\.tsx?$/,
                    exclude: /node_modules/,
                    use: {
                        loader: require.resolve('swc-loader'),
                        options: {
                            jsc: {
                                parser: { syntax: 'typescript', tsx: true },
                                transform: {
                                    react: { runtime: 'automatic', development: isDev },
                                },
                                target: 'es2020',
                            },
                            module: { type: 'es6' },
                        },
                    },
                },
                {
                    test: /\.css$/,
                    type: 'javascript/auto',
                    use: [
                        isDev ? require.resolve('style-loader') : CssExtractPlugin.loader,
                        {
                            loader: require.resolve('css-loader'),
                            options: {
                                esModule: true,
                                url: { filter: (url) => !url.startsWith('/') },
                                modules: {
                                    auto: (resourcePath) => resourcePath.includes('.module.css'),
                                    namedExport: false,
                                    exportLocalsConvention: 'as-is',
                                    localIdentName: isDev
                                        ? '[name]__[local]__[hash:base64:5]'
                                        : '[hash:base64:8]',
                                },
                            },
                        },
                    ],
                },
                {
                    test: /\.(png|jpe?g|gif|webp|ico|svg|woff2?|ttf|eot)$/i,
                    type: 'asset',
                    parser: { dataUrlCondition: { maxSize: 4 * 1024 } },
                },
            ],
        },
        plugins: [
            new FederationPlugin({
                name: 'unison_settings',
                filename: 'remoteEntry.js',
                exposes: {
                    './page': './src/index.ts',
                    './desktop': './src/legacy.ts',
                    './mobile': './src/legacy.ts',
                },
                shared,
            }),
            ...(!isDev
                ? [
                      new CssExtractPlugin({
                          filename: 'assets/[name].[contenthash:8].css',
                          chunkFilename: 'assets/[name].[contenthash:8].css',
                      }),
                  ]
                : []),
        ],
        optimization: {
            runtimeChunk: false,
            // Hosts load only remoteEntry.js, so its injected dev-server startup must
            // stay in that file instead of requiring additional initial script tags.
            splitChunks: { chunks: 'async' },
        },
        performance: false,
        stats: 'errors-warnings',
        infrastructureLogging: { level: 'error' },
        devServer: {
            host,
            port,
            hot: true,
            historyApiFallback: false,
            static: false,
            headers: {
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
                'Cache-Control': 'no-store',
                'X-Content-Type-Options': 'nosniff',
            },
            allowedHosts: 'all',
            client: { overlay: { errors: true, warnings: false } },
        },
        ...(isRspack ? { experiments: { css: false } } : {}),
    };
}

function loadPlugins(bundler) {
    if (bundler === 'rspack') {
        const { rspack } = require('@rspack/core');
        return {
            FederationPlugin: rspack.container.ModuleFederationPluginV1,
            CssExtractPlugin: rspack.CssExtractRspackPlugin,
        };
    }

    if (bundler !== 'webpack') {
        throw new Error(`Unknown settings bundler "${bundler}".`);
    }

    const webpack = require('webpack');
    return {
        FederationPlugin: webpack.container.ModuleFederationPlugin,
        CssExtractPlugin: require('mini-css-extract-plugin'),
    };
}

module.exports = { createBundlerConfig };
