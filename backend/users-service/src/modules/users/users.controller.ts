import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type {
	CreateProfileRequest,
	DeleteAvatarRequest,
	DeleteProfileRequest,
	DeleteProfileResponse,
	GetMeRequest,
	UpdateProfileRequest,
	UserProfile
} from '@unison-messanger/contracts/gen/users';

import { UsersService } from './users.service';

@Controller()
export class UsersController {
	public constructor(private readonly usersService: UsersService) {}

	@GrpcMethod('UsersService', 'GetMe')
	public async getMe(data: GetMeRequest): Promise<UserProfile> {
		return await this.usersService.getMe(data);
	}

	@GrpcMethod('UsersService', 'CreateProfile')
	public async createProfile(
		data: CreateProfileRequest
	): Promise<UserProfile> {
		return await this.usersService.createProfile(data);
	}

	@GrpcMethod('UsersService', 'UpdateProfile')
	public async updateProfile(
		data: UpdateProfileRequest
	): Promise<UserProfile> {
		return await this.usersService.updateProfile(data);
	}

	@GrpcMethod('UsersService', 'DeleteProfile')
	public async deleteProfile(
		data: DeleteProfileRequest
	): Promise<DeleteProfileResponse> {
		return await this.usersService.deleteProfile(data);
	}

	@GrpcMethod('UsersService', 'DeleteAvatar')
	public async deleteAvatar(
		data: DeleteAvatarRequest
	): Promise<UserProfile> {
		return await this.usersService.deleteAvatar(data);
	}
}
