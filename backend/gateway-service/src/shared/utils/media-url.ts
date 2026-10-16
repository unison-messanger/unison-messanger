export function mediaFileUrl(publicBaseUrl: string, key: string): string {
	return `${publicBaseUrl.replace(/\/$/, '')}/files/${key.replace(/^\//, '')}`;
}
