export class UpdateUserDto {
	public username?: string | null;
	public displayName?: string | null;
	public bio?: string | null;
	public status?: string | null;
	public discoverable?: boolean;
	public showStatus?: boolean;
}
