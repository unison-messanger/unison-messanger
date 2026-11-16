const path = require('path');
const { getPublicEnv } = require('./loadEnv.cjs');
const { getSecurityHeaders } = require('./securityHeaders.cjs');
const { createAuthRemotePromise, getAuthSharedDependencies } = require('./authFederation.cjs');
const { createSettingsRemotePromise } = require('./settingsFederation.cjs');
const { getRuntimeConfig, sendRuntimeConfig } = require('./runtimeConfig.cjs');

const TARGETS = new Set(['desktop', 'mobile']);

function assertTarget(target) {
    if (!TARGETS.has(target)) {
        throw new Error(`Unknown APP_TARGET "${target}". Use "desktop" or "mobile".`);
    }
}

function getDefaultPort(target) {
    return target === 'mobile' ? 3000 : 3000;
}

function createAlias(rootDir, isDev) {
    const src = path.resolve(rootDir, 'src');
    const uiKitSrc = path.resolve(rootDir, '../ui-kit/src');

    return {
        '@': src,
        '@/app': path.join(src, 'app'),
        '@/shared': path.join(src, 'shared'),
        '@/entities': path.join(src, 'entities'),
        '@/features': path.join(src, 'features'),
        '@/desktop': path.join(src, 'desktop'),
        '@/mobile': path.join(src, 'mobile'),
        ...(isDev ? {
            '@unison-messanger/ui-kit$': path.join(uiKitSrc, 'index.ts'),
            '@unison-messanger/ui-kit/phone$': path.join(uiKitSrc, 'common/lib/phone/index.ts'),
            '@unison-messanger/ui-kit/styles.css$': path.join(uiKitSrc, 'common/styles/index.css'),
        } : {}),
    };
}

function createSwcLoaderOptions(isDev) {
    return {
        jsc: {
            parser: {
                syntax: 'typescript',
                tsx: true,
            },
            transform: {
                react: {
                    runtime: 'automatic',
                    refresh: isDev,
                    development: isDev,
                },
            },
            target: 'es2020',
        },
        module: {
            type: 'es6',
        },
    };
}

function createBundlerConfig({
    bundler,
    target,
    mode,
    rootDir,
    host = process.env.HOST || '0.0.0.0',
    port = Number(process.env.PORT) || getDefaultPort(target),
}) {
    assertTarget(target);

    const isDev = mode !== 'production';
    const isRspack = bundler === 'rspack';
    const publicEnv = getPublicEnv();
    const runtimeConfig = getRuntimeConfig({ isDev });
    const outputPath = path.resolve(rootDir, 'dist', target);
    const securityHeaders = getSecurityHeaders({
        isDev,
        publicApiUrl: publicEnv.PUBLIC_API_URL,
        publicChatApiUrl: publicEnv.PUBLIC_CHAT_API_URL,
        publicMediaUrl: publicEnv.PUBLIC_MEDIA_URL,
        ...runtimeConfig,
    });

    const { HtmlPlugin, DefinePlugin, CopyPlugin, CssExtractPlugin, ReactRefreshPlugin, ModuleFederationPlugin } =
        loadPlugins(bundler, isDev);

    const cssExtractLoader = isDev ? require.resolve('style-loader') : CssExtractPlugin.loader;

    return {
        name: `${bundler}-${target}`,
        mode: isDev ? 'development' : 'production',
        context: rootDir,
        entry: path.join(rootDir, 'src/entries', `${target}.tsx`),
        target: ['web', 'es2020'],
        devtool: isDev ? 'cheap-module-source-map' : 'source-map',
        output: {
            path: outputPath,
            uniqueName: `unison-core-${target}`,
            publicPath: '/',
            filename: isDev ? 'assets/[name].js' : 'assets/[name].[contenthash:8].js',
            chunkFilename: isDev ? 'assets/[name].js' : 'assets/[name].[contenthash:8].js',
            assetModuleFilename: 'assets/[name].[contenthash:8][ext]',
            clean: true,
        },
        resolve: {
            extensions: ['.tsx', '.ts', '.js', '.json'],
            alias: createAlias(rootDir, isDev),
        },
        module: {
            rules: [
                {
                    test: /\.tsx?$/,
                    exclude: /node_modules/,
                    use: {
                        loader: require.resolve('swc-loader'),
                        options: createSwcLoaderOptions(isDev),
                    },
                },
                {
                    test: /\.css$/,
                    type: 'javascript/auto',
                    use: [
                        cssExtractLoader,
                        {
                            loader: require.resolve('css-loader'),
                            options: {
                                esModule: true,
                                importLoaders: 0,
                                url: {
                                    filter: (url) => !url.startsWith('/'),
                                },
                                modules: {
                                    namedExport: false,
                                    exportLocalsConvention: 'as-is',
                                    auto: (resourcePath) => resourcePath.includes('.module.css'),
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
                    parser: {
                        dataUrlCondition: {
                            maxSize: 4 * 1024,
                        },
                    },
                },
            ],
        },
        plugins: [
            new ModuleFederationPlugin({
                name: `unison_core_${target}`,
                remotes: { auth: createAuthRemotePromise(), settings: createSettingsRemotePromise() },
                shared: getAuthSharedDependencies(),
            }),
            new DefinePlugin({
                'process.env.NODE_ENV': JSON.stringify(isDev ? 'development' : 'production'),
                'process.env.APP_TARGET': JSON.stringify(target),
                'process.env.PUBLIC_API_URL': JSON.stringify(publicEnv.PUBLIC_API_URL),
                'process.env.PUBLIC_CHAT_API_URL': JSON.stringify(publicEnv.PUBLIC_CHAT_API_URL),
                'process.env.PUBLIC_MEDIA_URL': JSON.stringify(publicEnv.PUBLIC_MEDIA_URL),
                'process.env.NEXT_PUBLIC_API_URL': JSON.stringify(publicEnv.PUBLIC_API_URL),
                'process.env.NEXT_PUBLIC_MEDIA_URL': JSON.stringify(publicEnv.PUBLIC_MEDIA_URL),
            }),
            new HtmlPlugin({
                template: path.join(rootDir, 'src/index.html'),
                filename: 'index.html',
                scriptLoading: 'defer',
                minify: !isDev,
            }),
            new CopyPlugin({
                patterns: [
                    {
                        from: path.join(rootDir, 'public'),
                        to: outputPath,
                        noErrorOnMissing: true,
                        globOptions: {
                            ignore: ['**/.DS_Store'],
                        },
                    },
                ],
            }),
            ...(isDev
                ? []
                : [
                      new CssExtractPlugin({
                          filename: 'assets/[name].[contenthash:8].css',
                          chunkFilename: 'assets/[name].[contenthash:8].css',
                      }),
                  ]),
            ...(isDev && ReactRefreshPlugin ? [new ReactRefreshPlugin()] : []),
        ],
        optimization: {
            splitChunks: {
                chunks: 'all',
            },
            minimize: !isDev,
        },
        performance: false,
        stats: isDev ? 'errors-warnings' : 'normal',
        infrastructureLogging: {
            level: 'error',
        },
        devServer: {
            host,
            port,
            hot: true,
            historyApiFallback: true,
            compress: true,
            headers: securityHeaders,
            static: {
                directory: path.join(rootDir, 'public'),
                publicPath: '/',
            },
            client: {
                overlay: {
                    errors: true,
                    warnings: false,
                },
            },
            allowedHosts: 'all',
            setupMiddlewares: (middlewares) => {
                const { geoCountryMiddleware } = require('../server/geoCountry.cjs');
                middlewares.unshift({
                    name: 'runtime-config',
                    path: '/runtime-config.js',
                    middleware: (_request, response) => sendRuntimeConfig(response, { isDev: true }),
                });
                middlewares.unshift({
                    name: 'geo-country',
                    path: '/api/geo/country',
                    middleware: geoCountryMiddleware,
                });
                return middlewares;
            },
        },
        ...(isRspack
            ? {
                  experiments: {
                      css: false,
                  },
              }
            : {}),
    };
}

function loadPlugins(bundler, isDev) {
    if (bundler === 'rspack') {
        const { rspack } = require('@rspack/core');
        const ReactRefreshPlugin = isDev
            ? resolveConstructor(
                  require('@rspack/plugin-react-refresh'),
                  'ReactRefreshRspackPlugin',
              )
            : null;

        return {
            HtmlPlugin: rspack.HtmlRspackPlugin,
            DefinePlugin: rspack.DefinePlugin,
            CopyPlugin: rspack.CopyRspackPlugin,
            CssExtractPlugin: rspack.CssExtractRspackPlugin,
            ReactRefreshPlugin,
            ModuleFederationPlugin: rspack.container.ModuleFederationPluginV1,
        };
    }

    const webpack = require('webpack');
    const HtmlWebpackPlugin = require('html-webpack-plugin');
    const CopyWebpackPlugin = require('copy-webpack-plugin');
    const MiniCssExtractPlugin = require('mini-css-extract-plugin');
    const ReactRefreshPlugin = isDev
        ? resolveConstructor(require('@pmmmwh/react-refresh-webpack-plugin'))
        : null;

    return {
        HtmlPlugin: HtmlWebpackPlugin,
        DefinePlugin: webpack.DefinePlugin,
        CopyPlugin: CopyWebpackPlugin,
        CssExtractPlugin: MiniCssExtractPlugin,
        ReactRefreshPlugin,
        ModuleFederationPlugin: webpack.container.ModuleFederationPlugin,
    };
}

function resolveConstructor(mod, namedExport) {
    if (typeof mod === 'function') {
        return mod;
    }

    if (namedExport && typeof mod?.[namedExport] === 'function') {
        return mod[namedExport];
    }

    if (typeof mod?.default === 'function') {
        return mod.default;
    }

    throw new Error(`Cannot resolve plugin constructor${namedExport ? ` "${namedExport}"` : ''}`);
}

module.exports = { createBundlerConfig, getDefaultPort };
