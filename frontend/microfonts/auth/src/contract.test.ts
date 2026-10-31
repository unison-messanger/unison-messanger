import { expect, it } from 'vitest';
import type { AuthClientModule } from '../../../contracts/auth';
import * as client from './client';

const contract: AuthClientModule = client;

it('preserves the version 1 client contract consumed by independently built hosts', () => {
    expect(contract.AUTH_CONTRACT_VERSION).toBe(1);
    expect(contract.getAccessTokenServerSnapshot()).toBeNull();
});
