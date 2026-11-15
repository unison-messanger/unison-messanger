const { createRemotePromise } = require('./remoteFederation.cjs');

function createSettingsRemotePromise({ timeoutMs = 15000 } = {}) {
    return createRemotePromise({
        scope: 'unison_settings', configKey: 'settingsRemoteUrl', label: 'Settings', timeoutMs,
    });
}

module.exports = { createSettingsRemotePromise };
