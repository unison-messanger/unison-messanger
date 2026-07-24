export interface SendSmsRequest {
	phone: string;
	text: string;
}

export interface SendSmsResponse {
	ok: boolean;
}
