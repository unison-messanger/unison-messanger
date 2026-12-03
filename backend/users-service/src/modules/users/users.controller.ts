import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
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

import { UsersService } from './users.service';

@Controller()
export class UsersController {
	public constructor(private readonly usersService: UsersService) {}

	@GrpcMethod('UsersService', 'GetUser')
	public async getUser(data: GetUserRequest): Promise<UserProfile> {
		return await this.usersService.getUser(data);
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
	public async deleteAvatar(data: DeleteAvatarRequest): Promise<UserProfile> {
		return await this.usersService.deleteAvatar(data);
	}

	@GrpcMethod('UsersService', 'SearchUsers')
	public async searchUsers(
		data: SearchUsersRequest
	): Promise<SearchUsersResponse> {
		return await this.usersService.searchUsers(data);
	}
	@GrpcMethod('UsersService', 'ListContacts')
	public listContacts(
		data: ListContactsRequest
	): Promise<ListContactsResponse> {
		return this.usersService.listContacts(data);
	}

	@GrpcMethod('UsersService', 'SetContact')
	public setContact(data: SetContactRequest): Promise<SetContactResponse> {
		return this.usersService.setContact(data);
	}
}
