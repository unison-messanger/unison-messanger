import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RpcException } from '@nestjs/microservices';
import { RpcStatus } from '@unison-messanger/common';
import type {
	CreateProfileRequest,
	DeleteAvatarRequest,
	DeleteProfileRequest,
	DeleteProfileResponse,
	GetUserRequest,
	ListContactsRequest,
	ListContactsResponse,
	SearchUsersRequest,
	SearchUsersResponse,
	SetContactRequest,
	SetContactResponse,
	UpdateProfileRequest,
	UserProfile
} from '@unison-messanger/contracts/gen/users';
import { randomUUID } from 'crypto';
import { extname } from 'path';

import type { AllConfigs } from '@/config';
import { MediaService } from '@/infrastructure/media/media.service';

import type { Avatar, User } from '../../../prisma/generated/client';

import { assertAvatarImage } from './avatar-file';
import { CreateUserDto, UpdateUserDto } from './dto';
import { UsersRepository, type UserWithAvatars } from './users.repository';

const MAX_AVATARS = 10;

function isOwnedAvatarKey(userId: string, key: string): boolean {
	const parts = key.split('/');
	return (
		parts.length === 3 &&
		parts[0] === 'avatars' &&
		parts[1] === userId &&
		/^[A-Za-z0-9_-]{1,128}$/.test(userId) &&
		/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(parts[2]) &&
		!parts[2].includes('..')
	);
}

function storedAvatarKey(stored: string): string {
	// Legacy profiles can have only the primary URL, without an Avatar row.
	// Never pass a URL, query parameters, or an arbitrary path to media.
	const path = stored.split(/[?#]/, 1)[0];
	return (
		path.match(
			/^(?:https?:\/\/[^/]+\/(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*\/)?|\/?(?:files\/)?)(avatars\/.*)$/
		)?.[1] ?? ''
	);
}

@Injectable()
export class UsersService {
	public constructor(
		private readonly usersRepository: UsersRepository,
		private readonly mediaService: MediaService,
		private readonly configService: ConfigService<AllConfigs>
	) {}

	public async getUser(data: GetUserRequest): Promise<UserProfile> {
		const user = await this.usersRepository.findById(data.userId);

		if (!user) {
			throw new RpcException({
				code: RpcStatus.NOT_FOUND,
				message: 'User profile not found'
			});
		}

		return this.toProfile(user, data.viewerUserId === data.userId);
	}

	public async createProfile(
		data: CreateProfileRequest
	): Promise<UserProfile> {
		const existing = await this.usersRepository.findById(data.userId);

		if (existing) {
			throw new RpcException({
				code: RpcStatus.ALREADY_EXISTS,
				message: 'User profile already exists'
			});
		}

		if (!data.username || !data.displayName) {
			throw new RpcException({
				code: RpcStatus.INVALID_ARGUMENT,
				message: 'username and displayName are required'
			});
		}

		const taken = await this.usersRepository.findByUsername(data.username);

		if (taken) {
			throw new RpcException({
				code: RpcStatus.ALREADY_EXISTS,
				message: 'Username is already taken'
			});
		}

		const createDto = new CreateUserDto();
		createDto.id = data.userId;
		createDto.username = data.username;
		createDto.displayName = data.displayName;
		createDto.bio =
			data.bio !== undefined && data.bio !== '' ? data.bio : null;

		try {
			const user = await this.usersRepository.create(createDto);

			return this.toProfile(user);
		} catch (error) {
			if (
				typeof error === 'object' &&
				error !== null &&
				'code' in error &&
				(error as { code: string }).code === 'P2002'
			) {
				throw new RpcException({
					code: RpcStatus.ALREADY_EXISTS,
					message: 'Username is already taken'
				});
			}

			throw error;
		}
	}

	public async updateProfile(
		data: UpdateProfileRequest
	): Promise<UserProfile> {
		const existing = await this.usersRepository.findById(data.userId);

		if (!existing) {
			throw new RpcException({
				code: RpcStatus.NOT_FOUND,
				message: 'User profile not found'
			});
		}

		if (data.username !== undefined && data.username !== '') {
			const taken = await this.usersRepository.findByUsername(
				data.username
			);

			if (taken && taken.id !== data.userId) {
				throw new RpcException({
					code: RpcStatus.ALREADY_EXISTS,
					message: 'Username is already taken'
				});
			}
		}

		const updateData = this.toUpdateUserDto(data);

		try {
			const user = await this.usersRepository.update(
				data.userId,
				updateData
			);

			return this.toProfile(user);
		} catch (error) {
			if (
				typeof error === 'object' &&
				error !== null &&
				'code' in error &&
				(error as { code: string }).code === 'P2002'
			) {
				throw new RpcException({
					code: RpcStatus.ALREADY_EXISTS,
					message: 'Username is already taken'
				});
			}

			throw error;
		}
	}

	public async uploadAvatar(
		userId: string,
		file: Express.Multer.File
	): Promise<UserProfile> {
		await assertAvatarImage(file);

		const existing = await this.usersRepository.findById(userId);

		if (!existing) {
			throw new RpcException({
				code: RpcStatus.NOT_FOUND,
				message: 'User profile not found'
			});
		}

		const count = await this.usersRepository.countAvatars(userId);

		if (count >= MAX_AVATARS) {
			throw new RpcException({
				code: RpcStatus.RESOURCE_EXHAUSTED,
				message: `Maximum of ${MAX_AVATARS} avatars allowed`
			});
		}

		const ext = extname(file.originalname) || '';
		const key = `avatars/${userId}/${randomUUID()}${ext}`;

		await this.mediaService.upload(userId, key, file);
		let user: UserWithAvatars;
		try {
			user = await this.usersRepository.createPrimaryAvatar({
				userId,
				key,
				url: this.mediaPublicUrl(key)
			});
		} catch (error: unknown) {
			// Compensate only a confirmed missing profile. A timeout alone
			// does not prove that the database write failed.
			if (
				typeof error === 'object' &&
				error !== null &&
				'code' in error &&
				error.code === 'P2025'
			) {
				await this.mediaService.delete(userId, key);
				throw new RpcException({
					code: RpcStatus.NOT_FOUND,
					message: 'User profile not found'
				});
			}
			throw error;
		}

		return this.toProfile(user);
	}

	public async deleteAvatar(data: DeleteAvatarRequest): Promise<UserProfile> {
		const avatar = await this.usersRepository.findAvatarById(data.avatarId);

		if (
			!avatar ||
			avatar.userId !== data.userId ||
			!isOwnedAvatarKey(data.userId, avatar.key)
		) {
			throw new RpcException({
				code: RpcStatus.NOT_FOUND,
				message: 'Avatar not found'
			});
		}

		await this.mediaService.delete(data.userId, avatar.key);
		await this.usersRepository.deleteAvatar(avatar.id);

		const latest = await this.usersRepository.findLatestAvatar(data.userId);

		await this.usersRepository.setPrimaryAvatar(
			data.userId,
			latest ? this.mediaPublicUrl(latest.key) : null
		);

		const user = await this.usersRepository.findById(data.userId);

		if (!user) {
			throw new RpcException({
				code: RpcStatus.NOT_FOUND,
				message: 'User profile not found'
			});
		}

		return this.toProfile(user);
	}

	public async searchUsers(
		data: SearchUsersRequest
	): Promise<SearchUsersResponse> {
		const query = data.query?.trim() ?? '';

		if (query.length < 1) {
			return { items: [] };
		}

		const limit =
			data.limit && data.limit > 0 ? Math.min(data.limit, 20) : 20;

		const users = await this.usersRepository.search({
			query,
			excludeUserId: data.userId,
			limit
		});

		return {
			items: users.map((user) => this.toProfile(user, false))
		};
	}

	public async listContacts(
		data: ListContactsRequest
	): Promise<ListContactsResponse> {
		const cursor = data.cursor ?? '';
		if (cursor.length > 128) {
			throw new RpcException({
				code: RpcStatus.INVALID_ARGUMENT,
				message: 'Invalid contact cursor'
			});
		}
		const limit = 50;
		const contacts = await this.usersRepository.listContacts(
			data.userId,
			cursor,
			limit + 1
		);
		const page = contacts
			.slice(0, limit)
			.map(({ contact }) => this.toProfile(contact, false));

		return {
			items: page,
			nextCursor: contacts.length > limit ? (page.at(-1)?.id ?? '') : ''
		};
	}

	public async setContact(
		data: SetContactRequest
	): Promise<SetContactResponse> {
		if (
			!data.contactUserId ||
			data.contactUserId.length > 128 ||
			data.contactUserId === data.userId
		) {
			throw new RpcException({
				code: RpcStatus.INVALID_ARGUMENT,
				message: 'Invalid contact user ID'
			});
		}
		if (!data.saved) {
			await this.usersRepository.removeContact(
				data.userId,
				data.contactUserId
			);
			return { contact: undefined };
		}
		try {
			const contact = await this.usersRepository.saveContact(
				data.userId,
				data.contactUserId
			);
			return { contact: this.toProfile(contact, false) };
		} catch (error: unknown) {
			if (
				typeof error === 'object' &&
				error !== null &&
				'code' in error &&
				(error.code === 'P2003' || error.code === 'P2025')
			) {
				throw new RpcException({
					code: RpcStatus.NOT_FOUND,
					message: 'User profile not found'
				});
			}
			throw error;
		}
	}

	public async deleteProfile(
		data: DeleteProfileRequest
	): Promise<DeleteProfileResponse> {
		const existing = await this.usersRepository.findById(data.userId);

		if (!existing) {
			throw new RpcException({
				code: RpcStatus.NOT_FOUND,
				message: 'User profile not found'
			});
		}

		const keys = new Set(existing.avatars.map(({ key }) => key));
		if (existing.avatar) keys.add(storedAvatarKey(existing.avatar));
		for (const key of keys) {
			if (isOwnedAvatarKey(data.userId, key)) {
				await this.mediaService.delete(data.userId, key);
			}
		}

		if (!(await this.usersRepository.deleteIfUnchanged(existing))) {
			throw new RpcException({
				code: RpcStatus.ABORTED,
				message: 'Profile changed during deletion, retry the operation'
			});
		}

		return { ok: true };
	}

	private toUpdateUserDto(data: UpdateProfileRequest): UpdateUserDto {
		const dto = new UpdateUserDto();

		if (data.username !== undefined) {
			dto.username = data.username === '' ? null : data.username;
		}

		if (data.displayName !== undefined) {
			dto.displayName = data.displayName === '' ? null : data.displayName;
		}

		if (data.bio !== undefined) {
			dto.bio = data.bio === '' ? null : data.bio;
		}

		if (data.status !== undefined) {
			const status = data.status.trim();
			if ([...status].length > 80) {
				throw new RpcException({
					code: RpcStatus.INVALID_ARGUMENT,
					message: 'Status must be 80 characters or shorter'
				});
			}
			dto.status = status || null;
		}

		dto.discoverable = data.discoverable;
		dto.showStatus = data.showStatus;
		return dto;
	}

	private toProfile(
		user: UserWithAvatars | User,
		isOwner = true
	): UserProfile {
		const avatars =
			'avatars' in user && Array.isArray(user.avatars)
				? user.avatars
				: [];

		const mappedAvatars = avatars.map((avatar: Avatar) => ({
			id: avatar.id,
			url: this.mediaPublicUrl(avatar.key),
			createdAt: avatar.createdAt.toISOString()
		}));

		let primaryAvatar = '';
		if (user.avatar) {
			const match =
				avatars.find(
					(avatar: Avatar) =>
						avatar.url === user.avatar ||
						user.avatar.includes(avatar.key)
				) ?? null;
			primaryAvatar = match
				? this.mediaPublicUrl(match.key)
				: this.mediaPublicUrlFromStored(user.avatar);
		}

		return {
			id: user.id,
			username: user.username ?? '',
			displayName: user.displayName ?? '',
			avatar: primaryAvatar,
			bio: user.bio ?? '',
			status:
				isOwner || user.showStatus ? (user.status ?? '') : undefined,
			discoverable: isOwner ? user.discoverable : undefined,
			showStatus: isOwner ? user.showStatus : undefined,
			createdAt: user.createdAt.toISOString(),
			updatedAt: user.updatedAt.toISOString(),
			avatars: mappedAvatars
		};
	}

	private mediaPublicUrl(key: string): string {
		const publicUrl = this.configService.get('media.publicUrl', {
			infer: true
		});
		return `${publicUrl.replace(/\/$/, '')}/files/${key.replace(/^\//, '')}`;
	}

	/** Best-effort rewrite for legacy direct S3 URLs stored without a matching avatar row. */
	private mediaPublicUrlFromStored(stored: string): string {
		const marker = '/avatars/';
		const index = stored.indexOf(marker);
		if (index === -1) {
			return stored;
		}
		return this.mediaPublicUrl(stored.slice(index + 1));
	}
}
