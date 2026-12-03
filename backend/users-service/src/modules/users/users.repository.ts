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

	public async delete(id: string): Promise<User> {
		return await this.prismaService.user.delete({
			where: { id }
		});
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

	public async createAvatar(data: {
		userId: string;
		key: string;
		url: string;
	}): Promise<Avatar> {
		return await this.prismaService.avatar.create({ data });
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
