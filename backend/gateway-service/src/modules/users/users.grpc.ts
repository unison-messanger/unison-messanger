import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import type {
	CreateProfileRequest,
	DeleteAvatarRequest,
	DeleteProfileRequest,
	GetUserRequest,
	ListContactsRequest,
	SearchUsersRequest,
	SetContactRequest,
	UpdateProfileRequest,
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

	public createProfile(request: CreateProfileRequest) {
		return this.usersService.createProfile(request);
	}

	public updateProfile(request: UpdateProfileRequest) {
		return this.usersService.updateProfile(request);
	}

	public deleteProfile(request: DeleteProfileRequest) {
		return this.usersService.deleteProfile(request);
	}

	public deleteAvatar(request: DeleteAvatarRequest) {
		return this.usersService.deleteAvatar(request);
	}

	public searchUsers(request: SearchUsersRequest) {
		return this.usersService.searchUsers(request);
	}
	public listContacts(request: ListContactsRequest) {
		return this.usersService.listContacts(request);
	}

	public setContact(request: SetContactRequest) {
		return this.usersService.setContact(request);
	}
}
