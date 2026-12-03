import type { DeviceSession, SecuritySettingsActions, SecondFactorSettings } from '../../../../contracts/settings';
import { activeEncryptionUser, chatEncryptionFingerprint } from '@/entities/message/lib/chatEncryption';
import { apiRequest, chatRequest } from '@/shared/api';

const path = '/auth/security/second-factor';
const sessionsPath = '/auth/security/sessions';
const keysPath = '/v1/encryption/keys';

export const securitySettingsActions: SecuritySettingsActions = {
    read: () => apiRequest<SecondFactorSettings>(path),
    readFingerprint: () => chatEncryptionFingerprint(activeEncryptionUser()),
    readSessions: async () => (await apiRequest<{ sessions?: DeviceSession[] }>(sessionsPath)).sessions ?? [],
    revokeSession: async id => { await apiRequest(`${sessionsPath}/${encodeURIComponent(id)}`, { method: 'DELETE' }); },
    readEncryptionDevices: async () => {
        const response = await chatRequest<{ keys: Array<{ key_id: string; created_at?: string }> }>(keysPath);
        return response.keys.map(key => ({ id: key.key_id, createdAt: key.created_at }));
    },
    revokeEncryptionDevice: id => chatRequest<void>(`${keysPath}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    manage: (action, code) => apiRequest<SecondFactorSettings>(path, {
        method: 'POST',
        body: { action, code },
    }),
};
