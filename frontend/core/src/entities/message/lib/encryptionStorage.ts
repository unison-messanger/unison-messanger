import { createDeviceKey, type DeviceKey } from './encryptionProtocol';

type StoreName = 'devices' | 'trustedKeys';
let database: Promise<IDBDatabase> | undefined;
const devices = new Map<string, Promise<DeviceKey>>();

function openDatabase() {
    if (!database) {
        database = new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open('unison-chat-encryption', 1);
            request.onupgradeneeded = () => {
                request.result.createObjectStore('devices');
                request.result.createObjectStore('trustedKeys');
            };
            request.onsuccess = () => {
                request.result.onversionchange = () => {
                    request.result.close();
                    database = undefined;
                };
                resolve(request.result);
            };
            request.onerror = () => reject(request.error);
        }).catch((error: unknown) => {
            database = undefined;
            throw error;
        });
    }
    return database;
}

async function read<T>(storeName: StoreName, key: string): Promise<T | undefined> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const request = db.transaction(storeName).objectStore(storeName).get(key);
        request.onsuccess = () => resolve(request.result as T | undefined);
        request.onerror = () => reject(request.error);
    });
}

async function update<T>(storeName: StoreName, key: string, value: (previous?: T) => T): Promise<T> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, 'readwrite');
        const store = transaction.objectStore(storeName);
        const request = store.get(key);
        let stored: T;
        request.onsuccess = () => {
            stored = value(request.result as T | undefined);
            store.put(stored, key);
        };
        transaction.oncomplete = () => resolve(stored);
        transaction.onabort = () => reject(transaction.error);
    });
}

// IndexedDB can persist a non-exportable CryptoKey directly. The second read
// in the write transaction preserves a device created concurrently by a tab.
export function localDevice(userId: string): Promise<DeviceKey> {
    const cached = devices.get(userId);
    if (cached) return cached;
    const loading = read<DeviceKey>('devices', userId).then(async (saved) => {
        if (saved) return saved;
        const device = await createDeviceKey();
        return update<DeviceKey>('devices', userId, current => current ?? device);
    }).catch((error: unknown) => {
        devices.delete(userId);
        throw error;
    });
    devices.set(userId, loading);
    return loading;
}

function trustKey(viewerId: string, contactId: string) {
    return JSON.stringify([viewerId, contactId]);
}

export function trustedDeviceIds(viewerId: string, contactId: string) {
    return read<string[]>('trustedKeys', trustKey(viewerId, contactId));
}

export function rememberDeviceIds(viewerId: string, contactId: string, ids: string[], initialOnly: boolean) {
    return update<string[]>('trustedKeys', trustKey(viewerId, contactId), previous => (
        previous && initialOnly ? previous : [...new Set([...(previous ?? []), ...ids])]
    ));
}
