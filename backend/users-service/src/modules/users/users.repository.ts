import { Injectable } from '@nestjs/common';

import { PrismaService } from '@/infrastructure/prisma/prisma.service';

import type { Avatar, User } from '../../../prisma/generated/client';

import { CreateUserDto, UpdateUserDto } from './dto';

export type UserWithAvatars = User & { avatars: Avatar[] };

@Injectable()
export class UsersRepository {
	public constructor(private readonly prismaService: PrismaService) {}

	public async findById(id: string): Promise<UserWithAvatars | null> {
		return await this.prismaService.user.findUnique({
			where: { id },
			include: {
				avatars: {
					orderBy: { createdAt: 'desc' }
				}
			}
		});
	}

	public async findByUsername(username: string): Promise<User | null> {
		return await this.prismaService.user.findUnique({
			where: { username }
		});
	}

	public async search(params: {
		query: string;
		excludeUserId: string;
		limit: number;
	}): Promise<UserWithAvatars[]> {
		const query = params.query.trim();

		if (!query) {
			return [];
		}

		return await this.prismaService.user.findMany({
			where: {
				AND: [
					{ id: { not: params.excludeUserId } },
					{ discoverable: true },
					{
						OR: [
							{ id: { equals: query, mode: 'insensitive' } },
							{
								username: {
									contains: query,
									mode: 'insensitive'
								}
							},
							{
								displayName: {
									contains: query,
									mode: 'insensitive'
								}
							}
						]
					}
				]
			},
			include: {
				avatars: {
					orderBy: { createdAt: 'desc' }
				}
			},
			orderBy: [{ username: 'asc' }, { id: 'asc' }],
			take: params.limit
		});
	}

	public async create(data: CreateUserDto): Promise<UserWithAvatars> {
		return await this.prismaService.user.create({
			data: {
				id: data.id,
				username: data.username,
				displayName: data.displayName,
				bio: data.bio ?? null
			},
			include: {
				avatars: {
					orderBy: { createdAt: 'desc' }
				}
			}
		});
	}

	public async update(
		id: string,
		data: UpdateUserDto
	): Promise<UserWithAvatars> {
		return await this.prismaService.user.update({
			where: { id },
			data,
			include: {
				avatars: {
					orderBy: { createdAt: 'desc' }
				}
			}
		});
	}

	public async deleteIfUnchanged(user: UserWithAvatars): Promise<boolean> {
		// An upload authorized before the block may have committed during
		// media cleanup. Preserve its key for the next deletion attempt.
		const result = await this.prismaService.user.deleteMany({
			where: {
				id: user.id,
				avatar: user.avatar,
				updatedAt: user.updatedAt,
				avatars: {
					none: { id: { notIn: user.avatars.map(({ id }) => id) } }
				}
			}
		});
		return result.count === 1;
	}

	public async listContacts(ownerId: string, cursor: string, take: number) {
		return this.prismaService.contact.findMany({
			where: { ownerId, contactId: { gt: cursor } },
			select: { contact: true },
			orderBy: { contactId: 'asc' },
			take
		});
	}

	public async saveContact(ownerId: string, contactId: string) {
		await this.prismaService.contact.createMany({
			data: { ownerId, contactId },
			skipDuplicates: true
		});
		return this.prismaService.user.findUniqueOrThrow({
			where: { id: contactId }
		});
	}

	public async removeContact(
		ownerId: string,
		contactId: string
	): Promise<void> {
		await this.prismaService.contact.deleteMany({
			where: { ownerId, contactId }
		});
	}

	public async countAvatars(userId: string): Promise<number> {
		return await this.prismaService.avatar.count({
			where: { userId }
		});
	}

	public async createPrimaryAvatar(data: {
		userId: string;
		key: string;
		url: string;
	}): Promise<UserWithAvatars> {
		// Commit the avatar and its profile reference in one nested write.
		return this.prismaService.user.update({
			where: { id: data.userId },
			data: {
				avatar: data.url,
				avatars: { create: { key: data.key, url: data.url } }
			},
			include: { avatars: { orderBy: { createdAt: 'desc' } } }
		});
	}

	public async findAvatarById(id: string): Promise<Avatar | null> {
		return await this.prismaService.avatar.findUnique({
			where: { id }
		});
	}

	public async deleteAvatar(id: string): Promise<Avatar> {
		return await this.prismaService.avatar.delete({
			where: { id }
		});
	}

	public async setPrimaryAvatar(
		userId: string,
		avatarUrl: string | null
	): Promise<void> {
		await this.prismaService.user.update({
			where: { id: userId },
			data: { avatar: avatarUrl }
		});
	}

	public async findLatestAvatar(userId: string): Promise<Avatar | null> {
		return await this.prismaService.avatar.findFirst({
			where: { userId },
			orderBy: { createdAt: 'desc' }
		});
	}
}
