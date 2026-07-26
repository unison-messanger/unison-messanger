export class CreateUserDto {
	public id: string;
	public username: string;
	public displayName: string;
	public bio?: string | null;
}
