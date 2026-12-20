import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';

import { MediaService } from '@/infrastructure/media/media.service';
import { AvatarsHttpController } from '@/modules/users/avatars.http.controller';
import { UsersRepository } from '@/modules/users/users.repository';
import { UsersService } from '@/modules/users/users.service';

const png = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
	'base64'
);

describe('POST /avatars', () => {
	let app: INestApplication<Server>;
	const remove = jest.fn().mockResolvedValue(undefined);
	const upload = jest.fn((_userId: string, key: string) =>
		Promise.resolve({ key })
	);
	const repository = {
		countAvatars: jest.fn().mockResolvedValue(0),
		findById: jest.fn().mockResolvedValue({ id: 'member' }),
		createPrimaryAvatar: jest.fn().mockResolvedValue({
			id: 'member',
			createdAt: new Date(),
			updatedAt: new Date(),
			avatars: []
		})
	};

	beforeAll(async () => {
		const module = await Test.createTestingModule({
			controllers: [AvatarsHttpController],
			providers: [
				UsersService,
				{ provide: UsersRepository, useValue: repository },
				{ provide: MediaService, useValue: { upload, delete: remove } },
				{
					provide: ConfigService,
					useValue: new ConfigService({
						media: { publicUrl: 'https://media.example.invalid' }
					})
				}
			]
		}).compile();
		app = module.createNestApplication();
		await app.init();
	});

	afterAll(async () => {
		await app.close();
	});
	beforeEach(() => jest.clearAllMocks());

	it('uploads a PNG using the current user as owner', async () => {
		await request(app.getHttpServer())
			.post('/avatars')
			.set('x-user-id', 'member')
			.attach('file', png, 'avatar.PNG')
			.expect(201);
		expect(upload).toHaveBeenCalledWith(
			'member',
			expect.stringMatching(/^avatars\/member\/[\da-f-]+\.PNG$/),
			expect.objectContaining({ mimetype: 'image/png', buffer: png })
		);
		expect(repository.createPrimaryAvatar).toHaveBeenCalledWith({
			userId: 'member',
			key: upload.mock.calls[0][1],
			url: `https://media.example.invalid/files/${upload.mock.calls[0][1]}`
		});
	});

	it('removes the new file when the profile was deleted during the upload', async () => {
		repository.createPrimaryAvatar.mockRejectedValueOnce({ code: 'P2025' });
		await request(app.getHttpServer())
			.post('/avatars')
			.set('x-user-id', 'member')
			.attach('file', png, 'avatar.png')
			.expect(404);
		expect(remove).toHaveBeenCalledTimes(1);
		expect(remove).toHaveBeenCalledWith('member', upload.mock.calls[0][1]);
	});

	it.each([
		['empty', Buffer.alloc(0), 'avatar.png', 'image/png'],
		['wrong extension', png, 'avatar.gif', 'image/png'],
		['wrong MIME type', png, 'avatar.png', 'text/plain'],
		[
			'disguised text',
			Buffer.from('not an image'),
			'avatar.png',
			'image/png'
		],
		['mismatched bytes', png, 'avatar.jpg', 'image/jpeg']
	] as const)(
		'rejects %s before storage',
		async (_title, bytes, filename, contentType) => {
			await request(app.getHttpServer())
				.post('/avatars')
				.set('x-user-id', 'member')
				.attach('file', bytes, { filename, contentType })
				.expect(400);
			expect(upload).not.toHaveBeenCalled();
			expect(repository.createPrimaryAvatar).not.toHaveBeenCalled();
		}
	);

	it('enforces the media service upload limit', async () => {
		await request(app.getHttpServer())
			.post('/avatars')
			.set('x-user-id', 'member')
			.attach('file', Buffer.alloc(32 * 1024 * 1024 + 1), 'avatar.png')
			.expect(413);
		expect(upload).not.toHaveBeenCalled();
	});

	it('requires the user ID and a file', async () => {
		await request(app.getHttpServer())
			.post('/avatars')
			.attach('file', png, 'a.png')
			.expect(400);
		await request(app.getHttpServer())
			.post('/avatars')
			.set('x-user-id', 'member')
			.expect(400);
		await request(app.getHttpServer())
			.post('/avatars')
			.set('x-user-id', 'group/member')
			.attach('file', png, 'a.png')
			.expect(400);
		expect(upload).not.toHaveBeenCalled();
	});

	it('rejects the eleventh avatar before writing media', async () => {
		repository.countAvatars.mockResolvedValueOnce(10);
		await request(app.getHttpServer())
			.post('/avatars')
			.set('x-user-id', 'member')
			.attach('file', png, 'a.png')
			.expect(429);
		expect(upload).not.toHaveBeenCalled();
	});
});
