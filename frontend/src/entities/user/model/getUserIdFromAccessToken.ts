export function getUserIdFromAccessToken(token: string): string | null {
    try {
        const payloadPart = token.split('.')[1];

        if (!payloadPart) {
            return null;
        }

        const normalized = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
        const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
        const payload = JSON.parse(atob(padded)) as { userId?: unknown };

        return typeof payload.userId === 'string' ? payload.userId : null;
    } catch {
        return null;
    }
}
