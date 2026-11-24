import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import type {
	CreateProfileRequest,
	DeleteAvatarRequest,
	DeleteProfileRequest,
	GetSettingsRequest,
	GetUserRequest,
	SearchUsersRequest,
	UpdateProfileRequest,
	UpdateSettingsRequest,
	UploadAvatarRequest,
	UsersServiceClient
} from '@unison-messanger/contracts/gen/users';

@Injectable()
export class UsersClientGrpc implements OnModuleInit {
	private usersService: UsersServiceClient;

	public constructor(
		@Inject('USERS_PACKAGE') private readonly client: ClientGrpc
	) {}

	public onModuleInit() {
		this.usersService =
			this.client.getService<UsersServiceClient>('UsersService');
	}

	public getUser(request: GetUserRequest) {
		return this.usersService.getUser(request);
	}

	public getSettings(request: GetSettingsRequest) {
		return this.usersService.getSettings(request);
	}

	public updateSettings(request: UpdateSettingsRequest) {
		return this.usersService.updateSettings(request);
	}

	public createProfile(request: CreateProfileRequest) {
		return this.usersService.createProfile(request);
	}

	public updateProfile(request: UpdateProfileRequest) {
		return this.usersService.updateProfile(request);
	}

	public deleteProfile(request: DeleteProfileRequest) {
		return this.usersService.deleteProfile(request);
	}

	public uploadAvatar(request: UploadAvatarRequest) {
		return this.usersService.uploadAvatar(request);
	}

	public deleteAvatar(request: DeleteAvatarRequest) {
		return this.usersService.deleteAvatar(request);
	}

	public searchUsers(request: SearchUsersRequest) {
		return this.usersService.searchUsers(request);
	}
}
