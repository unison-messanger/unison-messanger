import { randomUUID } from 'crypto';
import { extname } from 'path';

import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { RpcStatus } from '@unison-messanger/common';
import type {
	CreateProfileRequest,
	DeleteAvatarRequest,
	DeleteProfileRequest,
	DeleteProfileResponse,
	GetMeRequest,
	UpdateProfileRequest,
	UserProfile
} from '@unison-messanger/contracts/gen/users';

import { MediaService } from '@/infrastructure/media/media.service';

import type { Avatar, User } from '../../../prisma/generated/client';

import { CreateUserDto, UpdateUserDto } from './dto';
import { assertAvatarImage } from './avatar-file';
import { UsersRepository, type UserWithAvatars } from './users.repository';

const MAX_AVATARS = 10;

@Injectable()
export class UsersService {
	public constructor(
		private readonly usersRepository: UsersRepository,
		private readonly mediaService: MediaService
	) {}

	public async getMe(data: GetMeRequest): Promise<UserProfile> {
		const user = await this.usersRepository.findById(data.userId);

		if (!user) {
			throw new RpcException({
				code: RpcStatus.NOT_FOUND,
				message: 'User profile not found'
			});
		}

		return this.toProfile(user);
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
		assertAvatarImage(file);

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

		const uploaded = await this.mediaService.upload(key, file);

		await this.usersRepository.createAvatar({
			userId,
			key: uploaded.key,
			url: uploaded.url
		});

		await this.usersRepository.setPrimaryAvatar(userId, uploaded.url);

		const user = await this.usersRepository.findById(userId);

		return this.toProfile(user!);
	}

	public async deleteAvatar(data: DeleteAvatarRequest): Promise<UserProfile> {
		const avatar = await this.usersRepository.findAvatarById(data.avatarId);

		if (!avatar || avatar.userId !== data.userId) {
			throw new RpcException({
				code: RpcStatus.NOT_FOUND,
				message: 'Avatar not found'
			});
		}

		await this.mediaService.delete(avatar.key);
		await this.usersRepository.deleteAvatar(avatar.id);

		const latest = await this.usersRepository.findLatestAvatar(data.userId);

		await this.usersRepository.setPrimaryAvatar(
			data.userId,
			latest?.url ?? null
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

		for (const avatar of existing.avatars) {
			await this.mediaService.delete(avatar.key);
		}

		await this.usersRepository.delete(data.userId);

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

		return dto;
	}

	private toProfile(user: UserWithAvatars | User): UserProfile {
		const avatars =
			'avatars' in user && Array.isArray(user.avatars) ? user.avatars : [];

		return {
			id: user.id,
			username: user.username ?? '',
			displayName: user.displayName ?? '',
			avatar: user.avatar ?? '',
			bio: user.bio ?? '',
			createdAt: user.createdAt.toISOString(),
			updatedAt: user.updatedAt.toISOString(),
			avatars: avatars.map((avatar: Avatar) => ({
				id: avatar.id,
				url: avatar.url,
				createdAt: avatar.createdAt.toISOString()
			}))
		};
	}
}
