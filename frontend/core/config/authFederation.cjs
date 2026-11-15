const { loadRemote, createRemotePromise } = require('./remoteFederation.cjs');

function loadAuthRemote(options = {}) {
    return loadRemote({ scope: 'unison_auth', configKey: 'authRemoteUrl', label: 'Auth', ...options });
}

function createAuthRemotePromise({ timeoutMs = 15000 } = {}) {
    return createRemotePromise({ scope: 'unison_auth', configKey: 'authRemoteUrl', label: 'Auth', timeoutMs });
}

function getAuthSharedDependencies() {
    return {
        react: { singleton: true, strictVersion: true, requiredVersion: '^19.2.4' },
        'react/jsx-runtime': { singleton: true, strictVersion: true, requiredVersion: '^19.2.4', packageName: 'react' },
        'react/jsx-dev-runtime': { singleton: true, strictVersion: true, requiredVersion: '^19.2.4', packageName: 'react' },
        'react-dom': { singleton: true, strictVersion: true, requiredVersion: '^19.2.4' },
        'react-dom/client': { singleton: true, strictVersion: true, requiredVersion: '^19.2.4', packageName: 'react-dom' },
        'react-router': { singleton: true, strictVersion: true, requiredVersion: '^7.8.0' },
    };
}

module.exports = { createAuthRemotePromise, getAuthSharedDependencies, loadAuthRemote };
