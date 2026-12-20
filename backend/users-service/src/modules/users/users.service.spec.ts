import { ConfigService } from '@nestjs/config';
import { RpcException } from '@nestjs/microservices';
import { Test } from '@nestjs/testing';
import { RpcStatus } from '@unison-messanger/common';

import { MediaService } from '@/infrastructure/media/media.service';

import { UsersRepository, type UserWithAvatars } from './users.repository';
import { UsersService } from './users.service';

const profile: UserWithAvatars = {
	id: 'alice',
	username: 'alice',
	displayName: 'Alice',
	avatar: null,
	bio: null,
	status: 'Private status',
	discoverable: true,
	showStatus: false,
	createdAt: new Date(),
	updatedAt: new Date(),
	avatars: []
};

describe('UsersService', () => {
	const media = { delete: jest.fn().mockResolvedValue(undefined) };
	const repository = {
		findById: jest.fn().mockResolvedValue(profile),
		findAvatarById: jest.fn(),
		deleteIfUnchanged: jest.fn().mockResolvedValue(true),
		search: jest.fn().mockResolvedValue([profile]),
		listContacts: jest.fn(),
		saveContact: jest.fn().mockResolvedValue(profile),
		removeContact: jest.fn(),
		update: jest.fn().mockResolvedValue(profile)
	};
	let service: UsersService;

	beforeAll(async () => {
		const module = await Test.createTestingModule({
			providers: [
				UsersService,
				{ provide: UsersRepository, useValue: repository },
				{ provide: ConfigService, useValue: {} },
				{ provide: MediaService, useValue: media }
			]
		}).compile();
		service = module.get(UsersService);
	});

	beforeEach(() => jest.clearAllMocks());

	it('removes only distinct owned avatar objects before deleting the profile', async () => {
		const existing = {
			...profile,
			avatar: 'https://storage.invalid/bucket/avatars/alice/legacy.png?test=value',
			avatars: [
				{ key: 'avatars/alice/current.png' },
				{ key: 'avatars/alice/current.png' },
				{ key: 'avatars/alice-old/foreign.png' },
				{ key: 'avatars/bob/foreign.png' },
				{ key: 'avatars/alice/../bob/other.png' },
				{ key: 'avatars/alice/%2F..%2Fbob.png' },
				{ key: 'chats/alice/attachment.png' }
			]
		};
		repository.findById.mockResolvedValueOnce(existing);
		await expect(
			service.deleteProfile({ userId: 'alice' })
		).resolves.toEqual({ ok: true });
		expect(media.delete.mock.calls).toEqual([
			['alice', 'avatars/alice/current.png'],
			['alice', 'avatars/alice/legacy.png']
		]);
		expect(repository.deleteIfUnchanged).toHaveBeenCalledWith(existing);
		expect(
			repository.deleteIfUnchanged.mock.invocationCallOrder[0]
		).toBeGreaterThan(media.delete.mock.invocationCallOrder[1]);
	});

	it.each([
		'https://storage.invalid/files/avatars/bob/avatar.png?path=/avatars/alice/a.png',
		'avatars/alice2/avatar.png',
		'avatars/bob/../alice/avatar.png',
		'chats/avatars/alice/attachment.png',
		'/files/avatars/alice/%2e%2e'
	])('ignores a foreign or malformed primary URL %s', async (avatar) => {
		repository.findById.mockResolvedValueOnce({ ...profile, avatar });
		await service.deleteProfile({ userId: 'alice' });
		expect(media.delete).not.toHaveBeenCalled();
		expect(repository.deleteIfUnchanged).toHaveBeenCalledTimes(1);
	});

	it('keeps the profile and keys after a partial media failure for an idempotent retry', async () => {
		const existing = {
			...profile,
			avatar: '/files/avatars/alice/a.png',
			avatars: [
				{ key: 'avatars/alice/a.png' },
				{ key: 'avatars/alice/b.png' }
			]
		};
		repository.findById
			.mockResolvedValueOnce(existing)
			.mockResolvedValueOnce(existing);
		media.delete
			.mockResolvedValueOnce(undefined)
			.mockRejectedValueOnce(new Error('storage offline'));
		await expect(
			service.deleteProfile({ userId: 'alice' })
		).rejects.toThrow('storage offline');
		expect(repository.deleteIfUnchanged).not.toHaveBeenCalled();
		await expect(
			service.deleteProfile({ userId: 'alice' })
		).resolves.toEqual({ ok: true });
		expect(repository.deleteIfUnchanged).toHaveBeenCalledTimes(1);
		expect(media.delete).toHaveBeenCalledTimes(4);
	});

	it('requests a retry if a concurrent upload changed the profile', async () => {
		repository.deleteIfUnchanged.mockResolvedValueOnce(false);
		await expect(
			service.deleteProfile({ userId: 'alice' })
		).rejects.toMatchObject({
			error: { code: RpcStatus.ABORTED }
		});
	});

	it('reports a missing profile without touching media', async () => {
		repository.findById.mockResolvedValueOnce(null);
		await expect(
			service.deleteProfile({ userId: 'alice' })
		).rejects.toMatchObject({
			error: { code: RpcStatus.NOT_FOUND }
		});
		expect(media.delete).not.toHaveBeenCalled();
		expect(repository.deleteIfUnchanged).not.toHaveBeenCalled();
	});

	it('rejects a foreign media key even when the avatar row belongs to the caller', async () => {
		repository.findAvatarById.mockResolvedValueOnce({
			userId: 'alice',
			key: 'avatars/bob/foreign.png'
		});
		await expect(
			service.deleteAvatar({ userId: 'alice', avatarId: 'id' })
		).rejects.toBeInstanceOf(RpcException);
		expect(media.delete).not.toHaveBeenCalled();
	});

	it('returns private status and visibility switches only to the owner', async () => {
		const owner = await service.getUser({
			userId: 'alice',
			viewerUserId: 'alice'
		});
		expect(owner).toMatchObject({
			status: 'Private status',
			discoverable: true,
			showStatus: false,
			avatars: []
		});
		const other = await service.getUser({
			userId: 'alice',
			viewerUserId: 'bob'
		});
		const search = await service.searchUsers({
			userId: 'bob',
			query: ' Alice ',
			limit: 500
		});
		expect(repository.search).toHaveBeenCalledWith({
			query: 'Alice',
			excludeUserId: 'bob',
			limit: 20
		});
		const saved = await service.setContact({
			userId: 'bob',
			contactUserId: 'alice',
			saved: true
		});
		expect(repository.saveContact).toHaveBeenCalledWith('bob', 'alice');
		for (const result of [other, search.items[0], saved.contact]) {
			expect(result).toMatchObject({ id: 'alice', displayName: 'Alice' });
			expect(result.status).toBeUndefined();
			expect(result.discoverable).toBeUndefined();
			expect(result.showStatus).toBeUndefined();
		}
	});

	it('preserves false privacy values and validates the status length', async () => {
		await service.updateProfile({
			userId: 'alice',
			status: '  ',
			discoverable: false,
			showStatus: false
		});
		expect(repository.update).toHaveBeenCalledWith(
			'alice',
			expect.objectContaining({
				status: null,
				discoverable: false,
				showStatus: false
			})
		);
		await expect(
			service.updateProfile({ userId: 'alice', status: 'a'.repeat(81) })
		).rejects.toBeInstanceOf(RpcException);
		expect(repository.update).toHaveBeenCalledTimes(1);
	});

	it('paginates contacts without leaking the next item or a hidden status', async () => {
		repository.listContacts.mockResolvedValueOnce(
			Array.from({ length: 51 }, (_, i) => ({
				contact: { ...profile, id: 'id' + (100 + i) }
			}))
		);
		const result = await service.listContacts({
			userId: 'bob',
			cursor: 'id099'
		});
		expect(repository.listContacts).toHaveBeenCalledWith(
			'bob',
			'id099',
			51
		);
		expect(result.items).toHaveLength(50);
		expect(result.nextCursor).toBe('id149');
		expect(result.items.every((item) => item.status === undefined)).toBe(
			true
		);
	});

	it('rejects adding oneself and removes only the requested contact', async () => {
		await expect(
			service.setContact({
				userId: 'bob',
				contactUserId: 'bob',
				saved: true
			})
		).rejects.toBeInstanceOf(RpcException);
		expect(repository.saveContact).not.toHaveBeenCalled();
		await service.setContact({
			userId: 'bob',
			contactUserId: 'alice',
			saved: false
		});
		expect(repository.removeContact).toHaveBeenCalledWith('bob', 'alice');
	});
});
