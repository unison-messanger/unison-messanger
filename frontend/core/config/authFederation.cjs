// Keep this function self-contained: the host embeds it in the generated remote promise.
function loadAuthRemote({ scope = 'unison_auth', timeoutMs = 15000 } = {}) {
    return new Promise((resolve, reject) => {
        const remoteUrl = globalThis.__UNISON_CONFIG__?.authRemoteUrl;

        if (typeof remoteUrl !== 'string' || !remoteUrl.trim()) {
            reject(new Error('Auth remote URL is missing from runtime config.'));
            return;
        }

        const getContainer = () => {
            const container = globalThis[scope];
            if (!container || typeof container.get !== 'function' || typeof container.init !== 'function') {
                throw new Error(`Auth remote "${scope}" did not expose a valid container.`);
            }
            return container;
        };

        if (globalThis[scope] !== undefined) {
            try {
                resolve(getContainer());
            } catch (error) {
                reject(error);
            }
            return;
        }

        const script = document.createElement('script');
        script.src = remoteUrl;
        script.async = true;
        let settled = false;

        const finish = (error) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            script.onload = null;
            script.onerror = null;

            if (error) {
                script.remove();
                reject(error);
                return;
            }

            try {
                // Return the original container so share-scope initialization failures propagate.
                resolve(getContainer());
            } catch (containerError) {
                reject(containerError);
            }
        };

        const timer = setTimeout(() => {
            finish(new Error(`Auth remote loading timed out after ${timeoutMs} ms: ${remoteUrl}`));
        }, timeoutMs);
        script.onload = () => finish();
        script.onerror = () => finish(new Error(`Auth remote failed to load: ${remoteUrl}`));
        document.head.appendChild(script);
    });
}

function createAuthRemotePromise({ timeoutMs = 15000 } = {}) {
    return `promise (${loadAuthRemote.toString()})(${JSON.stringify({ timeoutMs })})`;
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
