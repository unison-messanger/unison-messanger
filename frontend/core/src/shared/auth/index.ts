export {
    clearAccessToken,
    getAccessToken,
    getAccessTokenServerSnapshot,
    getAccessTokenSnapshot,
    setAccessToken,
    subscribeAccessToken,
} from 'auth/client';

import { AUTH_CONTRACT_VERSION, createAuthClient } from 'auth/client';
import { apiRequest } from '../api/http/client';

if (AUTH_CONTRACT_VERSION !== 1) {
    throw new Error('Unsupported auth remote contract');
}

export const authClient = createAuthClient(apiRequest);
export const { ensureAccessToken, logoutSession } = authClient;
