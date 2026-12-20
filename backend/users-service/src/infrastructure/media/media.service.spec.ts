import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RpcException } from '@nestjs/microservices';
import { Test } from '@nestjs/testing';

import { MediaService } from './media.service';

describe('MediaService.delete', () => {
	let media: MediaService;

	beforeAll(async () => {
		const module = await Test.createTestingModule({
			providers: [
				MediaService,
				{
					provide: ConfigService,
					useValue: new ConfigService({
						media: {
							baseUrl: 'https://storage.invalid',
							jwtSecret: 'test-secret'
						}
					})
				}
			]
		}).compile();
		media = module.get(MediaService);
	});

	afterEach(() => jest.restoreAllMocks());

	it('accepts a missing object on retry and sets a request deadline', async () => {
		const remove = jest
			.spyOn(globalThis, 'fetch')
			.mockResolvedValue(new Response(null, { status: 404 }));
		await media.delete('alice', 'avatars/alice/old.png');
		expect(remove).toHaveBeenCalledWith(
			'https://storage.invalid/files/avatars/alice/old.png',
			expect.objectContaining({ method: 'DELETE' })
		);
		expect(remove.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
	});

	it('reports a storage error so that profile deletion stops', async () => {
		jest.spyOn(Logger.prototype, 'error').mockImplementation(
			() => undefined
		);
		jest.spyOn(globalThis, 'fetch').mockResolvedValue(
			new Response(null, { status: 503 })
		);
		await expect(
			media.delete('alice', 'avatars/alice/old.png')
		).rejects.toBeInstanceOf(RpcException);
	});
});
